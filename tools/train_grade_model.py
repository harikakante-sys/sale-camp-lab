"""Train the small grade model of the on-phone photo model and export it as models/grade_model.json.

Input:  the 768 numbers per photo that photo_model.js made IN THE BROWSER (one JSON line per goat:
        {"id", "found", "vec"}), plus the goats list with the grader's grade.
        The numbers must come from the phone code itself so training and phone always agree.
Recipe: the same as the sales-camp-app project's photo model (standardise, 16 main directions, standardise,
        logistic regression C=0.3), but on the PHOTO ONLY (no sex, teeth or weight).
Usage:  python train_grade_model.py features.jsonl goats.json ../models/grade_model.json
It first reports how well a model trained only on goats before 20 Nov does on the December goats, then trains on all goats.
"""
import json, sys, warnings
import numpy as np
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
feat_path, goats_path, out_path = sys.argv[1:4]
VERSION = "lab-photo-v0"
goats = {g["id"]: g for g in json.load(open(goats_path))["goats"]}
rows = [json.loads(l) for l in open(feat_path) if l.strip()]
rows = {r["id"]: r for r in rows}          # last line wins if a goat was sent twice
ids = [i for i, r in rows.items() if r["found"] and r["vec"] and i in goats]
X = np.array([rows[i]["vec"] for i in ids], dtype=np.float64)
y = np.array([int(goats[i]["quality"][0]) for i in ids])
late = np.array([goats[i]["created_at"] >= "2026-11-20" for i in ids])
print(f"goats with numbers: {len(ids)} (of {len(rows)} processed); outline found in {len(ids)/len(rows):.0%}")

def fit(Xtr, ytr):
    s1 = StandardScaler().fit(Xtr); z = s1.transform(Xtr)
    pca = PCA(16, random_state=0).fit(z); p = pca.transform(z)
    s2 = StandardScaler().fit(p); lr = LogisticRegression(C=0.3, max_iter=5000).fit(s2.transform(p), ytr)
    return s1, pca, s2, lr
def predict(m, Xte):
    s1, pca, s2, lr = m
    return lr.predict_proba(s2.transform(pca.transform(s1.transform(Xte)))), lr.classes_

# honest check: train before 20 Nov, test on December
m = fit(X[~late], y[~late]); P, cl = predict(m, X[late]); pred = cl[P.argmax(1)]; yt = y[late]
print(f"\nHOLD-OUT (train {int((~late).sum())} goats before 20 Nov, test {int(late.sum())} December goats), photo only")
print(f"  exact grade {np.mean(pred == yt):.1%} | 1st-or-not {np.mean((pred == 1) == (yt == 1)):.1%} | AUC for 1st {roc_auc_score(yt == 1, P[:, list(cl).index(1)]):.3f}")
print(f"  always say 1st would score {np.mean(yt == 1):.1%} | always 2nd {np.mean(yt == 2):.1%} | 3rd-grade goats found {int(((pred == 3) & (yt == 3)).sum())} of {int((yt == 3).sum())}")
print("  guesses given:", {int(k): int(v) for k, v in zip(*np.unique(pred, return_counts=True))}, "| grader:", {int(k): int(v) for k, v in zip(*np.unique(yt, return_counts=True))})

# final model on everything
s1, pca, s2, lr = fit(X, y)
out = {"version": VERSION, "trained_on": int(len(ids)), "classes": [int(c) for c in lr.classes_],
       "scaler1": {"mean": s1.mean_.tolist(), "scale": s1.scale_.tolist()},
       "pca": {"mean": pca.mean_.tolist(), "components": pca.components_.tolist()},
       "scaler2": {"mean": s2.mean_.tolist(), "scale": s2.scale_.tolist()},
       "coef": lr.coef_.tolist(), "intercept": lr.intercept_.tolist()}
json.dump(out, open(out_path, "w"))
# the phone's arithmetic, done here with plain numpy, must agree with scikit-learn
z = (X[:50] - np.array(out["scaler1"]["mean"])) / np.array(out["scaler1"]["scale"])
p = (z - np.array(out["pca"]["mean"])) @ np.array(out["pca"]["components"]).T
s = (p - np.array(out["scaler2"]["mean"])) / np.array(out["scaler2"]["scale"])
lg = s @ np.array(out["coef"]).T + np.array(out["intercept"]); e = np.exp(lg - lg.max(1, keepdims=True)); mine = e / e.sum(1, keepdims=True)
ref, _ = predict((s1, pca, s2, lr), X[:50])
print(f"\nwrote {out_path}; phone arithmetic vs scikit-learn: max difference {np.abs(mine - ref).max():.2e}")
