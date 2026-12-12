"""Demand forecaster for new placements.

Selected approach (see docs/MODEL_EXPLANATION.md):
  * target: log(1 + units/month), months 2-3 after placement
  * training rows: labelled val_pairs + leakage-safe "backtest" placements
    (history cut at month M, pair first shipped in M+1, target = mean of
    shipments in M+2..M+3), down-weighted (0.1) because they are pack-granular
    and selection-biased; flag ``is_bt`` lets the trees learn the offset
  * model: LightGBM (Huber loss), 5 seeds averaged  ["lgbm" variant, the v1.1 fallback]
  * v1.3 "ensemble" variant (default): 0.5 * LightGBM + 0.5 * CatBoost in log space; pairs at new outlets
    are predicted by LightGBM with the peer-demand features instead (pre-registered, docs/EXPERIMENTS.md §7)
  * honest evaluation: 5-fold GroupKFold by outlet on val_pairs, out-of-fold
"""
from __future__ import annotations

from dataclasses import dataclass, field

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.model_selection import GroupKFold

from ml import config
from ml.evaluation.metrics import score
from ml.features.history import build_history
from ml.features.neighbor_features import NEIGHBOR_FEATURES
from ml.features.pair_features import CAT_FEATURES, NUM_FEATURES, build_grid_features

MODEL_CATS = ["type", "locality", "group"]
FEATURES = NUM_FEATURES + MODEL_CATS + ["is_bt"]
FEATURES_NEW = FEATURES + NEIGHBOR_FEATURES          # new-outlet model (v1.3)
CAT_SEEDS = 1                                        # CatBoost ~45 s per fit; 1 seed keeps the run < 30 min
CAT_PARAMS = dict(loss_function="RMSE", depth=6, learning_rate=0.05, iterations=1000, l2_leaf_reg=3.0,
                  verbose=0, thread_count=4, allow_writing_files=False)
BT_WEIGHT = 0.1
N_SEEDS = 5
PARAMS = dict(objective="huber", alpha=0.9, n_estimators=600, learning_rate=0.03, num_leaves=15,
              min_child_samples=20, subsample=0.8, subsample_freq=1, colsample_bytree=0.8,
              reg_lambda=1.0, verbose=-1, n_jobs=4)


def build_backtest(clean: pd.DataFrame, outlets: pd.DataFrame, skus: pd.DataFrame,
                   last_cutoff: str | None = None) -> pd.DataFrame:
    """Leakage-safe historical placements: features at month M, target M+2..M+3."""
    mp = clean.groupby(["outlet_id", "sku_id", "month"])["units"].sum().reset_index()
    months = sorted(clean["month"].unique())
    first = clean[~clean["is_return"]].groupby(["outlet_id", "sku_id"])["month"].min().reset_index()
    rows = []
    for ci in range(1, len(months) - 3):
        cut, m0, t1, t2 = months[ci], months[ci + 1], months[ci + 2], months[ci + 3]
        if last_cutoff and t2 > last_cutoff:
            break
        h = build_history(clean, outlets, skus, cutoff_month=cut)
        g = build_grid_features(h)
        intro = first[first["month"] == m0][["outlet_id", "sku_id"]]
        yy = mp[mp["month"].isin([t1, t2])].groupby(["outlet_id", "sku_id"])["units"].sum() / 2
        intro = intro.merge(yy.rename("y").reset_index(), on=["outlet_id", "sku_id"], how="left")
        intro["y"] = intro["y"].fillna(0).clip(lower=0)
        d = intro.merge(g, on=["outlet_id", "sku_id"])
        d["cut"] = cut
        rows.append(d)
    bt = pd.concat(rows, ignore_index=True)
    bt["is_bt"] = 1
    return bt


def _prep(df: pd.DataFrame, cat_levels: dict, feats: list[str] = FEATURES) -> pd.DataFrame:
    X = df.copy()
    for c in MODEL_CATS:
        X[c] = pd.Categorical(X[c].astype(str), categories=cat_levels[c])
    if "is_bt" not in X:
        X["is_bt"] = 0
    return X[feats]


def _as_str_cats(X: pd.DataFrame) -> pd.DataFrame:
    X = X.copy()
    for c in MODEL_CATS:
        X[c] = X[c].astype(str)
    return X


@dataclass
class ForecastResult:
    oof: pd.DataFrame                    # val pairs with OOF predictions of all candidate models
    comparison: list[dict]
    grid: pd.DataFrame                   # all pairs with features + final prediction
    residuals: dict                      # group -> np.ndarray of OOF log residuals (y - pred)
    importance: pd.DataFrame
    contrib_cols: list[str] = field(default_factory=list)
    p_calibration: list[dict] = field(default_factory=list)
    selected: str = "hybrid_lgbm"      # "ensemble_v13" for the v1.3 variant


class Forecaster:
    def __init__(self, seeds: int = N_SEEDS, bt_weight: float = BT_WEIGHT, variant: str | None = None):
        self.seeds = seeds
        self.bt_weight = bt_weight
        self.variant = variant or config.MODEL_VARIANT
        if self.variant not in ("ensemble", "lgbm"):
            raise ValueError(f"unknown model variant {self.variant!r}")
        self.models: list[lgb.LGBMRegressor] = []
        self.cat_levels: dict = {}

    @staticmethod
    def _fit_cat(X: pd.DataFrame, y: np.ndarray, w: np.ndarray) -> list:
        from catboost import CatBoostRegressor   # only the ensemble variant needs catboost
        return [CatBoostRegressor(**CAT_PARAMS, random_seed=config.SEED + s).fit(
            _as_str_cats(X), y, sample_weight=w, cat_features=MODEL_CATS) for s in range(CAT_SEEDS)]

    @staticmethod
    def _predict_cat(ms, X) -> np.ndarray:
        return np.mean([m.predict(_as_str_cats(X)) for m in ms], axis=0)

    def _fit(self, X: pd.DataFrame, y: np.ndarray, w: np.ndarray) -> list[lgb.LGBMRegressor]:
        ms = []
        for s in range(self.seeds):
            m = lgb.LGBMRegressor(**PARAMS, random_state=config.SEED + s)
            m.fit(X, y, sample_weight=w)
            ms.append(m)
        return ms

    @staticmethod
    def _predict(ms, X) -> np.ndarray:
        return np.mean([m.predict(X) for m in ms], axis=0)

    def fit_predict(self, val: pd.DataFrame, grid: pd.DataFrame, bt: pd.DataFrame,
                    baseline_pred: np.ndarray) -> ForecastResult:
        levels = {c: sorted(set(grid[c].astype(str)) | set(bt[c].astype(str))) for c in MODEL_CATS}
        self.cat_levels = levels
        v = val.merge(grid, on=["outlet_id", "sku_id"], how="left").rename(columns={"units_per_month": "y"})
        v["is_bt"] = 0
        ly = np.log1p(v["y"].to_numpy())
        Xv = _prep(v, levels)
        Xb = _prep(bt, levels)
        yb = np.log1p(bt["y"].to_numpy())
        folds = list(GroupKFold(n_splits=5).split(v, ly, groups=v["outlet_id"]))

        oof = {"baseline": baseline_pred}
        # --- simple honest alternatives (all OOF with a fold-fitted log shift)
        def shifted(col):
            x = v[col].fillna(v["skut_lq"]).to_numpy()
            p = np.zeros(len(v))
            for tr, te in folds:
                p[te] = x[te] + np.median(ly[tr] - x[tr])
            return np.expm1(p).clip(0)

        bl = np.log1p(baseline_pred)
        p = np.zeros(len(v))
        for tr, te in folds:
            p[te] = bl[te] + np.median(ly[tr] - bl[tr])
        oof["baseline_debiased"] = np.expm1(p).clip(0)
        oof["type_x_scale"] = shifted("naive")
        oof["similar_outlets_knn"] = shifted("knn_lq")
        oof["matrix_factorization"] = shifted("mf")
        oof["past_introductions"] = shifted("intro_t_lq")

        # --- LightGBM on val only, and the hybrid with backtest rows
        p_val, p_hyb = np.zeros(len(v)), np.zeros(len(v))
        for tr, te in folds:
            ms = self._fit(Xv.iloc[tr], ly[tr], np.ones(len(tr)))
            p_val[te] = self._predict(ms, Xv.iloc[te])
            X = pd.concat([Xv.iloc[tr], Xb])
            Y = np.r_[ly[tr], yb]
            W = np.r_[np.ones(len(tr)), np.full(len(Xb), self.bt_weight)]
            ms = self._fit(X, Y, W)
            p_hyb[te] = self._predict(ms, Xv.iloc[te])
        oof["lgbm_val_only"] = np.expm1(p_val).clip(0)
        oof["hybrid_lgbm"] = np.expm1(p_hyb).clip(0)
        p_sel, selected = p_hyb, "hybrid_lgbm"

        # --- v1.3: CatBoost on the same rows; LightGBM with peer features for new outlets
        new_v = (v["is_new"].to_numpy() == 1)
        if self.variant == "ensemble":
            Xv_n, Xb_n = _prep(v, levels, FEATURES_NEW), _prep(bt, levels, FEATURES_NEW)
            p_cat, p_new = np.zeros(len(v)), np.zeros(len(v))
            for tr, te in folds:
                Y = np.r_[ly[tr], yb]
                W = np.r_[np.ones(len(tr)), np.full(len(Xb), self.bt_weight)]
                p_cat[te] = self._predict_cat(self._fit_cat(pd.concat([Xv.iloc[tr], Xb]), Y, W), Xv.iloc[te])
                p_new[te] = self._predict(self._fit(pd.concat([Xv_n.iloc[tr], Xb_n]), Y, W), Xv_n.iloc[te])
            oof["catboost"] = np.expm1(p_cat).clip(0)
            p_sel = np.where(new_v, p_new, 0.5 * p_hyb + 0.5 * p_cat)
            selected = "ensemble_v13"
            oof[selected] = np.expm1(p_sel).clip(0)

        comparison = []
        meta = MODEL_DESCRIPTIONS
        for name, pr in oof.items():
            s = score(pr, v["y"])
            comparison.append({"name": name, **meta[name], **s})
        oof_df = v[["outlet_id", "sku_id", "y", "type", "group", "locality", "is_new", "is_key_account",
                    "months_active", "n_group_stocked", "oe"]].copy()
        for name, pr in oof.items():
            oof_df[f"pred_{name}"] = pr
        oof_df["fold"] = -1
        for i, (_, te) in enumerate(folds):
            oof_df.loc[oof_df.index[te], "fold"] = i

        # residual distributions per group (OOF, log space)
        res = ly - p_sel
        residuals = {g: res[(v["group"].astype(str) == g).to_numpy()] for g in v["group"].astype(str).unique()}
        residuals["__all__"] = res

        # p_pack calibration (OOF: residuals from other folds only)
        thr = np.log1p(v["min_pack"].to_numpy() / 2.0)
        p_oof = np.zeros(len(v))
        grp = v["group"].astype(str).to_numpy()
        for tr, te in folds:
            for i in te:
                r = res[tr][grp[tr] == grp[i]]
                p_oof[i] = np.mean(p_sel[i] + r >= thr[i])
        succ = (2 * v["y"].to_numpy() >= v["min_pack"].to_numpy()).astype(float)
        bins = [0, 0.2, 0.4, 0.6, 0.8, 1.0001]
        cal = []
        for lo, hi in zip(bins[:-1], bins[1:]):
            m = (p_oof >= lo) & (p_oof < hi)
            if m.sum():
                cal.append({"bin": f"{lo:.1f}–{min(hi, 1):.1f}", "predicted": round(float(p_oof[m].mean()), 3),
                            "observed": round(float(succ[m].mean()), 3), "n": int(m.sum())})
        brier = float(np.mean((p_oof - succ) ** 2))
        brier_const = float(np.mean((succ.mean() - succ) ** 2))
        oof_df["p_pack_oof"] = p_oof
        oof_df["success"] = succ

        # --- final fit on all labelled rows + backtest, predict the whole grid
        X = pd.concat([Xv, Xb])
        Y = np.r_[ly, yb]
        W = np.r_[np.ones(len(Xv)), np.full(len(Xb), self.bt_weight)]
        self.models = self._fit(X, Y, W)
        g = grid.copy()
        g["is_bt"] = 0
        Xg = _prep(g, levels)
        g["pred_log"] = self._predict(self.models, Xg)
        g["pred_log_lgbm"] = g["pred_log"]
        if self.variant == "ensemble":
            p_cat_g = self._predict_cat(self._fit_cat(X, Y, W), Xg)
            Xg_n = _prep(g, levels, FEATURES_NEW)
            p_new_g = self._predict(self._fit(pd.concat([Xv_n, Xb_n]), Y, W), Xg_n)
            g["pred_log"] = np.where(g["is_new"].to_numpy() == 1, p_new_g, 0.5 * g["pred_log"] + 0.5 * p_cat_g)
        g["pred_units"] = np.expm1(g["pred_log"]).clip(0)
        contrib = np.mean([m.predict(Xg, pred_contrib=True) for m in self.models], axis=0)
        contrib_cols = []
        for j, f in enumerate(FEATURES):
            if f == "is_bt":
                continue
            g[f"c_{f}"] = contrib[:, j].astype("float32")
            contrib_cols.append(f"c_{f}")
        g["c_bias"] = contrib[:, -1]
        imp = pd.DataFrame({"feature": FEATURES,
                            "importance": np.mean([m.booster_.feature_importance("gain") for m in self.models], axis=0)})
        imp = imp[imp["feature"] != "is_bt"].sort_values("importance", ascending=False)
        imp["importance"] = imp["importance"] / imp["importance"].sum()

        r = ForecastResult(oof=oof_df, comparison=comparison, grid=g, residuals=residuals,
                           importance=imp, contrib_cols=contrib_cols, p_calibration=cal, selected=selected)
        r.brier = brier
        r.brier_const = brier_const
        return r


MODEL_DESCRIPTIONS = {
    "baseline": {"label": "Официальный бейзлайн", "description": "Медиана продаж товара в точках того же типа, где он уже стоит (starter.ipynb)."},
    "baseline_debiased": {"label": "Бейзлайн с поправкой на перекос", "description": "Тот же бейзлайн, умноженный на единый коэффициент, подобранный на других фолдах."},
    "type_x_scale": {"label": "Тип точки × масштаб точки", "description": "Средняя продажа товара в точках этого типа плюс то, насколько точка крупнее/мельче похожих (в логарифмах), с поправкой на перекос."},
    "similar_outlets_knn": {"label": "Похожие точки (KNN)", "description": "Средние продажи товара у 30 точек с самым похожим профилем закупок."},
    "matrix_factorization": {"label": "Матричная факторизация", "description": "Низкоранговое дозаполнение матрицы «точка × товар» (soft-impute, ранг 6)."},
    "past_introductions": {"label": "Прошлые постановки", "description": "Как шли новые постановки этого товара в точки того же типа за год (месяцы 2–3 после завоза)."},
    "lgbm_val_only": {"label": "LightGBM на val_pairs", "description": "Градиентный бустинг на всех признаках, обучен только на размеченных парах."},
    "hybrid_lgbm": {"label": "Гибрид: LightGBM + бэктест постановок", "description": "LightGBM на val_pairs и исторических постановках (вес 0,1, без утечки), 5 сидов. Итоговая модель v1.1–v1.2, резервная с v1.3."},
    "catboost": {"label": "CatBoost + бэктест постановок", "description": "CatBoost на тех же строках и признаках (RMSE, глубина 6, 1000 деревьев), 1 сид."},
    "ensemble_v13": {"label": "Ансамбль v1.3", "description": "0,5 LightGBM + 0,5 CatBoost (в логарифмах); пары в новых точках — LightGBM с признаками спроса у похожих точек. Выбран как итоговый."},
}
