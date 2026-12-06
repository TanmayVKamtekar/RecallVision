# RecallVision AI Service

Initial CPU-compatible FastAPI + OpenCLIP service.

## Requirements
- Python 3.11 or 3.12 recommended
- Internet access for dependency installation and the first pretrained model download

## Install (Windows PowerShell)
Run these commands from this folder:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

If PowerShell blocks activation:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1
```

## Start
```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/docs and http://127.0.0.1:8000/health.

The first startup downloads pretrained OpenCLIP weights.

## Endpoints
- `GET /` — service information
- `GET /health` — health check
- `POST /embeddings/text` — JSON body: `{"text": "a dog playing in a park"}`
- `POST /embeddings/image` — multipart upload field named `file`

Image uploads accept JPEG, PNG, and WebP, up to 10 MB.

## Integration status
This is the standalone AI service only. It does not connect directly to MongoDB, Cloudinary, or Express yet. The next step is to connect the existing Express backend and reuse the existing `Photo.embedding` field.
