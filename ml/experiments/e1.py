from harness import *
import json
t=time.time()
R = {}
R["ref_huber_s5"] = lgb_oof(seeds=5); rep("ref hybrid huber (5 seeds)", R["ref_huber_s5"], f"{time.time()-t:.0f}s")
np.save("ref_oof.npy", R["ref_huber_s5"])
R["ref_s3"] = lgb_oof(seeds=3); rep("ref hybrid huber (3 seeds)", R["ref_s3"])
R["l1"] = lgb_oof({"objective":"regression_l1"}); rep("L1 (median) objective", R["l1"])
R["l2"] = lgb_oof({"objective":"regression"}); rep("L2 objective", R["l2"])
R["fair"] = lgb_oof({"objective":"fair","fair_c":0.5}); rep("Fair loss c=0.5", R["fair"])
for w in (0.05, 0.2, 0.4):
    R[f"btw{w}"] = lgb_oof(bt_w=w); rep(f"bt_weight={w}", R[f"btw{w}"])
R["val_only"] = lgb_oof(bt_w=0.0); rep("val only (bt weight 0)", R["val_only"])
pickle.dump(R, open("e1.pkl","wb"))
print("total", time.time()-t)
