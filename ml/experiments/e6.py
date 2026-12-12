from harness import *
ref = np.load("ref_oof.npy"); res = ly - ref
price = v["price_kzt"].to_numpy(float); mp = v["min_pack"].to_numpy(float); y = v["y"].to_numpy()
rep_id = v["outlet_id"].map(raw.outlets.set_index("outlet_id")["rep_id"]).astype(str).to_numpy()
def scen(pred_log):
    """OOF scenario stats: residuals from other folds, same group."""
    P, EV1, EV2, LO, EL = (np.zeros(len(v)) for _ in range(5))
    for tr, te in folds:
        for g in np.unique(grp[te]):
            ii = te[grp[te]==g]; r = res[tr][grp[tr]==g]
            Y = np.expm1(pred_log[ii,None]+r[None,:]).clip(0); s = 2*Y >= mp[ii,None]
            P[ii]=s.mean(1); LO[ii]=np.quantile(Y,0.1,axis=1)
            EV1[ii]=np.where(s, Y*price[ii,None], -mp[ii,None]*price[ii,None]).mean(1)
            EV2[ii]=np.where(s, 2*Y*price[ii,None], -mp[ii,None]*price[ii,None]).mean(1)
            EL[ii]=((~s)*mp[ii,None]*price[ii,None]).mean(1)
    return P, EV1, EV2, LO, EL
P, EV1, EV2, LO, EL = scen(ref)
succ = 2*y >= mp
U1 = np.where(succ, y*price, -mp*price); U2 = np.where(succ, 2*y*price, -mp*price)
pu = np.expm1(ref).clip(0)
base = C["base_val"]
strategies = {
 "EV, p>=0.5 (production)": (EV1, (EV1>0)&(P>=0.5)),
 "EV (1 month), no p filter": (EV1, EV1>0),
 "EV (2 months)": (EV2, EV2>0),
 "forecast units": (pu, np.ones(len(v),bool)),
 "forecast value (units*price)": (pu*price, np.ones(len(v),bool)),
 "P(sell pack)": (P+1e-6*pu, np.ones(len(v),bool)),
 "conservative: q10 value": (LO*price, np.ones(len(v),bool)),
 "EV - expected loss (risk-averse)": (EV1-EL, EV1>0),
 "baseline value, 2*base>=pack": (base*price, 2*base>=mp),
}
rng = np.random.default_rng(42)
rows=[]
for K in (15, 5):
    for name,(sc,ok) in strategies.items():
        sel=[]
        for r in np.unique(rep_id):
            ii = np.where((rep_id==r)&ok)[0]; ii = ii[np.argsort(-sc[ii])][:K]; sel.extend(ii)
        sel=np.array(sel,int)
        rows.append(dict(K=K, strategy=name, n=len(sel), U1=U1[sel].sum()/1e6, U2=U2[sel].sum()/1e6, success=succ[sel].mean(),
                         KA=(v.type.astype(str).to_numpy()[sel]=="сеть").mean(), mean_p=P[sel].mean()))
    rr=[]
    for _ in range(200):
        sel=[]
        for r in np.unique(rep_id):
            ii=np.where(rep_id==r)[0]; sel.extend(rng.choice(ii,min(K,len(ii)),replace=False))
        rr.append((U1[sel].sum()/1e6, succ[sel].mean()))
    rows.append(dict(K=K,strategy="random (mean of 200)", n=len(sel), U1=np.mean([a for a,_ in rr]), U2=np.nan, success=np.mean([b for _,b in rr]), KA=np.nan, mean_p=np.nan))
print(pd.DataFrame(rows).round(3).to_string())
# calibration at top: p bins incl. >=0.99
for lo,hi in [(0,.2),(.2,.4),(.4,.6),(.6,.8),(.8,.95),(.95,.99),(.99,1.01)]:
    m=(P>=lo)&(P<hi); print(f"p in [{lo},{hi}): n={m.sum()} predicted={P[m].mean():.3f} observed={succ[m].mean():.3f}")
# ranking stability across model variants (EV strategy, K=15)
def picks(pl):
    P_,E_,*_ = scen(pl); out=set()
    for r in np.unique(rep_id):
        ii=np.where((rep_id==r)&(E_>0)&(P_>=0.5))[0]; out|=set(ii[np.argsort(-E_[ii])][:15])
    return out
a=picks(ref)
for nm in ("p_l2","p_hz3","p_hgb"):
    b=picks(np.load(nm+".npy")); print(f"top-15 overlap ref vs {nm}: Jaccard={len(a&b)/len(a|b):.3f}")
