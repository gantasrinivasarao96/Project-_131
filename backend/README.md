# Project 131 — FastAPI Backend Service

Separately deployable Python 3.12 backend wrapping the preserved `project131_dev/` engine with Ruff, Bandit, SQLite metadata history, and safe ZIP handling.

## Build & Run with Docker (from workspace root)

```bash
docker build -f backend/Dockerfile -t project131-backend:0.2.0 .
docker run -d \
  --name project131-backend \
  -p 8000:8000 \
  -v $(pwd)/database:/app/database \
  -e ALLOWED_ORIGINS="http://localhost:3000" \
  project131-backend:0.2.0
```

Verify health:

```bash
curl http://127.0.0.1:8000/api/health
```

## Connect the Express / React App

Set in your server environment:

```env
PYTHON_API_URL=http://127.0.0.1:8000
```

When `PYTHON_API_URL` is unset, the Express gateway falls back to **Mode A (`local_python`)** using `/usr/bin/python3` and `backend/cli_bridge.py` directly on `project131_dev/` (reporting Ruff/Bandit honestly as `unavailable` when absent).
