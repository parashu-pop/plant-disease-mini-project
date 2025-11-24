# Plant Disease Prediction — Agribuddy

This repository contains a small web app for plant disease prediction using a PyTorch model.

Structure
- `backend/` — training and inference scripts (PyTorch) and a small Express orchestration server.
- `frontend/` — React + Vite UI for uploading an image and seeing the top prediction.
- `dataset/` — the Plant Disease dataset (not included in remote by default — keep locally).

Quick start (development)
1. Backend (Python): create venv, install requirements, run training to produce `backend/artifacts/model_epoch1.pth`.
2. Start backend server: `node backend/index.js` (Express server must be running on port 5000).
3. Frontend: `cd frontend && npm install && npm run dev` and open the Vite URL.

Notes
- Training is manual to avoid long-running jobs from the browser. Run training with `python train.py --data ../dataset --out artifacts --epochs 5 --batch 32`.
- If you push this repo to GitHub, avoid pushing `backend/artifacts/` (large model files). Use Git LFS or keep model artifacts outside the repo.

Maintainer: Parashuram Watakar
