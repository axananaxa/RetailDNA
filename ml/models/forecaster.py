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
  * v1.4: the 6 CatBoost fits (5 OOF folds + final) run in parallel processes, sized to the machine's CPU / RAM
    (ml/models/parallel.py); predictions are bitwise identical to sequential fitting
  * research hooks (all off by default = production v1.3): extra feature columns, extra training rows with their own
    weight (fixed or chosen by nested CV inside each outer training fold), custom folds / seed, OOF-only mode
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
from ml.models.parallel import run_tasks, usable_cpus

MODEL_CATS = ["type", "locality", "group"]
FEATURES = NUM_FEATURES + MODEL_CATS + ["is_bt"]
FEATURES_NEW = FEATURES + NEIGHBOR_FEATURES          # new-outlet model (v1.3)
CAT_SEEDS = 1                                        # CatBoost ~45 s per fit; 1 seed keeps the run < 30 min
CAT_PARAMS = dict(loss_function="RMSE", depth=6, learning_rate=0.05, iterations=1000, l2_leaf_reg=3.0,
                  verbose=0, thread_count=4, allow_writing_files=False)
CAT_RAM_GB = 0.75                                    # measured peak ~0.5 GB per worker (fit + grid predict), with margin
BT_WEIGHT = 0.1
EXTRA_WEIGHT_GRID = (0.0, 0.02, 0.05, 0.1)           # nested-CV candidates for extra (masked-pair) rows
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


def _cat_fit_predict(X: pd.DataFrame, y: np.ndarray, w: np.ndarray, X_pred: pd.DataFrame, seed0: int) -> np.ndarray:
    """One CatBoost ensemble member set (CAT_SEEDS seeds) fitted and applied; top-level so worker processes can run it."""
    from catboost import CatBoostRegressor   # only the ensemble variant needs catboost
    ms = [CatBoostRegressor(**CAT_PARAMS, random_seed=seed0 + s).fit(_as_str_cats(X), y, sample_weight=w,
                                                                       cat_features=MODEL_CATS) for s in range(CAT_SEEDS)]
    return np.mean([m.predict(_as_str_cats(X_pred)) for m in ms], axis=0)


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
    def __init__(self, seeds: int = N_SEEDS, bt_weight: float = BT_WEIGHT, variant: str | None = None,
                 extra_features: list[str] | None = None, extra_rows: pd.DataFrame | None = None,
                 extra_weight: float | str = 0.0, folds: list | None = None, seed0: int | None = None,
                 oof_only: bool = False, contributions: bool = True):
        self.seeds = seeds
        self.bt_weight = bt_weight
        self.variant = variant or config.MODEL_VARIANT
        if self.variant not in ("ensemble", "lgbm"):
            raise ValueError(f"unknown model variant {self.variant!r}")
        self.models: list[lgb.LGBMRegressor] = []
        self.cat_levels: dict = {}
        add = list(extra_features or []) + (["is_mask"] if extra_rows is not None else [])
        self.feats, self.feats_new = FEATURES + add, FEATURES_NEW + add
        self.extra_rows, self.extra_weight = extra_rows, extra_weight      # extra_rows: features + "y" (units/month)
        self.folds, self.seed0, self.oof_only = folds, seed0, oof_only
        self.contributions = contributions        # per-pair feature contributions (explanations); off where unused
        self.extra_weights_chosen: list[float] = []
        self.parallel_plan: dict = {}

    def _fit(self, X: pd.DataFrame, y: np.ndarray, w: np.ndarray, seeds: int | None = None) -> list[lgb.LGBMRegressor]:
        ms = []
        s0 = config.SEED if self.seed0 is None else self.seed0
        for s in range(self.seeds if seeds is None else seeds):
            m = lgb.LGBMRegressor(**PARAMS, random_state=s0 + s)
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
        ex = self.extra_rows is not None
        if ex:                                       # source flag for the extra (masked-pair) rows
            v["is_mask"] = 0
            bt = bt.assign(is_mask=0)
            grid = grid.assign(is_mask=0)
            E = self.extra_rows.assign(is_bt=0, is_mask=1)
        ly = np.log1p(v["y"].to_numpy())
        Xv = _prep(v, levels, self.feats)
        Xb = _prep(bt, levels, self.feats)
        yb = np.log1p(bt["y"].to_numpy())
        Xe = _prep(E, levels, self.feats) if ex else None
        ye = np.log1p(E["y"].to_numpy()) if ex else None
        folds = self.folds or list(GroupKFold(n_splits=5).split(v, ly, groups=v["outlet_id"]))
        outl = v["outlet_id"].astype(str).to_numpy()

        def rows(tr, w_extra, Xv_=Xv, Xb_=Xb, Xe_=Xe):
            """Training rows of one fit: val rows tr (weight 1) + backtest (bt_weight) + extra rows (w_extra)."""
            X, Y = [Xv_.iloc[tr], Xb_], [ly[tr], yb]
            W = [np.ones(len(tr)), np.full(len(Xb_), self.bt_weight)]
            if ex and w_extra > 0:
                X.append(Xe_); Y.append(ye); W.append(np.full(len(ye), w_extra))
            return pd.concat(X), np.concatenate(Y), np.concatenate(W)

        def extra_w(tr):
            """Weight of the extra rows for a fit on val rows tr: fixed, or nested CV on tr only (LightGBM, 1 seed)."""
            if not ex:
                return 0.0
            if self.extra_weight != "nested":
                return float(self.extra_weight)
            inner = list(GroupKFold(n_splits=4).split(tr, groups=outl[tr]))
            best = None
            for w in EXTRA_WEIGHT_GRID:
                err = 0.0
                for a, b in inner:
                    X, Y, W = rows(tr[a], w)
                    err += np.abs(self._predict(self._fit(X, Y, W, seeds=1), Xv.iloc[tr[b]]) - ly[tr[b]]).sum()
                if best is None or err < best[0]:
                    best = (err, w)
            return best[1]

        w_fold = [extra_w(tr) for tr, _ in folds]
        self.extra_weights_chosen = list(w_fold)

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
        for (tr, te), wf in zip(folds, w_fold):
            ms = self._fit(Xv.iloc[tr], ly[tr], np.ones(len(tr)))
            p_val[te] = self._predict(ms, Xv.iloc[te])
            ms = self._fit(*rows(tr, wf))
            p_hyb[te] = self._predict(ms, Xv.iloc[te])
        oof["lgbm_val_only"] = np.expm1(p_val).clip(0)
        oof["hybrid_lgbm"] = np.expm1(p_hyb).clip(0)
        p_sel, selected = p_hyb, "hybrid_lgbm"

        # --- v1.3: CatBoost on the same rows; LightGBM with peer features for new outlets
        new_v = (v["is_new"].to_numpy() == 1)
        s0 = config.SEED if self.seed0 is None else self.seed0
        g = None if self.oof_only else grid.copy()
        if g is not None:
            g["is_bt"] = 0
            Xg = _prep(g, levels, self.feats)
        w_final = None if self.oof_only else extra_w(np.arange(len(v)))
        if self.variant == "ensemble":
            Xv_n, Xb_n = _prep(v, levels, self.feats_new), _prep(bt, levels, self.feats_new)
            Xe_n = _prep(E, levels, self.feats_new) if ex else None
            # all CatBoost fits (OOF folds + final) are independent -> worker processes; identical predictions
            tasks = [(*rows(tr, wf), Xv.iloc[te], s0) for (tr, te), wf in zip(folds, w_fold)]
            if g is not None:
                tasks.append((*rows(np.arange(len(v)), w_final), Xg, s0))
            cat_out, self.parallel_plan = run_tasks(_cat_fit_predict, tasks, CAT_PARAMS["thread_count"], CAT_RAM_GB)
            p_cat, p_new = np.zeros(len(v)), np.zeros(len(v))
            for i, ((tr, te), wf) in enumerate(zip(folds, w_fold)):
                p_cat[te] = cat_out[i]
                p_new[te] = self._predict(self._fit(*rows(tr, wf, Xv_n, Xb_n, Xe_n)), Xv_n.iloc[te])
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
        if self.oof_only:
            r = ForecastResult(oof=oof_df, comparison=comparison, grid=None, residuals=residuals,
                               importance=pd.DataFrame(), p_calibration=cal, selected=selected)
            r.brier, r.brier_const = brier, brier_const
            return r

        # --- final fit on all labelled rows + backtest, predict the whole grid
        allv = np.arange(len(v))
        self.models = self._fit(*rows(allv, w_final))
        g["pred_log"] = self._predict(self.models, Xg)
        g["pred_log_lgbm"] = g["pred_log"]
        if self.variant == "ensemble":
            p_cat_g = cat_out[-1]
            Xg_n = _prep(g, levels, self.feats_new)
            p_new_g = self._predict(self._fit(*rows(allv, w_final, Xv_n, Xb_n, Xe_n)), Xg_n)
            g["pred_log"] = np.where(g["is_new"].to_numpy() == 1, p_new_g, 0.5 * g["pred_log"] + 0.5 * p_cat_g)
        g["pred_units"] = np.expm1(g["pred_log"]).clip(0)
        contrib_cols = []
        if self.contributions:
            # SHAP values are computed row by row: identical for any thread count (verified), so use every CPU
            contrib = np.mean([m.predict(Xg, pred_contrib=True, num_threads=usable_cpus()) for m in self.models], axis=0)
            for j, f in enumerate(self.feats):
                if f in ("is_bt", "is_mask"):
                    continue
                g[f"c_{f}"] = contrib[:, j].astype("float32")
                contrib_cols.append(f"c_{f}")
            g["c_bias"] = contrib[:, -1]
        imp = pd.DataFrame({"feature": self.feats,
                            "importance": np.mean([m.booster_.feature_importance("gain") for m in self.models], axis=0)})
        imp = imp[~imp["feature"].isin(["is_bt", "is_mask"])].sort_values("importance", ascending=False)
        imp["importance"] = imp["importance"] / imp["importance"].sum()

        r = ForecastResult(oof=oof_df, comparison=comparison, grid=g, residuals=residuals,
                           importance=imp, contrib_cols=contrib_cols, p_calibration=cal, selected=selected)
        r.brier = brier
        r.brier_const = brier_const
        return r


MODEL_DESCRIPTIONS = {
    "baseline": {"label": "Официальный бейзлайн", "description": "Медиана отгрузок товара в точках того же типа, где он уже стоит (starter.ipynb)."},
    "baseline_debiased": {"label": "Бейзлайн с поправкой на перекос", "description": "Тот же бейзлайн, умноженный на единый коэффициент, подобранный на других фолдах."},
    "type_x_scale": {"label": "Тип точки × масштаб точки", "description": "Средние отгрузки товара в точках этого типа плюс то, насколько точка крупнее/мельче похожих (в логарифмах), с поправкой на перекос."},
    "similar_outlets_knn": {"label": "Похожие точки (KNN)", "description": "Средние отгрузки товара у 30 точек с самым похожим профилем закупок."},
    "matrix_factorization": {"label": "Матричная факторизация", "description": "Низкоранговое дозаполнение матрицы «точка × товар» (soft-impute, ранг 6)."},
    "past_introductions": {"label": "Прошлые постановки", "description": "Как шли новые постановки этого товара в точки того же типа за год (месяцы 2–3 после завоза)."},
    "lgbm_val_only": {"label": "LightGBM на val_pairs", "description": "Градиентный бустинг на всех признаках, обучен только на размеченных парах."},
    "hybrid_lgbm": {"label": "Гибрид: LightGBM + бэктест постановок", "description": "LightGBM на val_pairs и исторических постановках (вес 0,1, без утечки), 5 сидов. Итоговая модель v1.1–v1.2, резервная с v1.3."},
    "catboost": {"label": "CatBoost + бэктест постановок", "description": "CatBoost на тех же строках и признаках (RMSE, глубина 6, 1000 деревьев), 1 сид."},
    "ensemble_v13": {"label": "Ансамбль v1.3", "description": "0,5 LightGBM + 0,5 CatBoost (в логарифмах); пары в новых точках — LightGBM с признаками спроса у похожих точек. Выбран как итоговый."},
}
