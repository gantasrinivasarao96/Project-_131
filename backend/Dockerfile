# Reproducible production container for Project 131 FastAPI backend
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PROJECT131_ENGINE_DIR=/app/project131_dev \
    PROJECT131_DATA_DIR=/app/database \
    MAX_UPLOAD_MB=25 \
    ALLOW_LOCAL_PATHS=false

RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY database/schema.sql /app/database/schema.sql
COPY backend/ /app/backend/
COPY project131_dev/ /app/project131_dev/

RUN useradd --create-home --shell /usr/sbin/nologin p131 \
    && mkdir -p /app/database/reports \
    && chown -R p131:p131 /app/database

USER p131
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3).read()"

CMD ["uvicorn", "backend.app:app", "--host", "0.0.0.0", "--port", "8000"]
