# NIDAA on a Hugging Face Docker Space (free CPU Basic: 2 vCPU, 16 GB RAM).
# Same build as the root Dockerfile, adapted to Spaces: port 7860, user 1000, CLIP weights baked into the
# image (no 1.7 GB download at each restart), public-deployment protections on (NIDAA_PUBLIC=true).
# Secrets are NOT in this file: set OPENAI_API_KEY and STAFF_TOKEN in the Space settings (Variables and secrets).
FROM node:22-bookworm-slim AS dashboard
WORKDIR /ui
COPY frontend/src/operations/package*.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY frontend/src/operations/ ./
RUN npm run build -- --base=/operations/

FROM node:22-bookworm-slim AS visitor
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY frontend/index.html frontend/vite.config.js ./
COPY frontend/public/ public/
COPY frontend/src/main.jsx src/
COPY frontend/src/visitor/ src/visitor/
COPY frontend/src/shared/ src/shared/
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    PORT=7860 DB_PATH=/data/nidaa.db USE_FIXTURES=false NIDAA_MODE=local NIDAA_PUBLIC=true \
    NIDAA_ANALYSIS_TIMEOUT_SECONDS=35 NIDAA_RATE_PER_CLIENT=15 NIDAA_RATE_WINDOW_SECONDS=600 NIDAA_DAILY_AI_CAP=300 \
    HF_HOME=/models HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_XET=1 HOME=/home/user
RUN useradd -m -u 1000 user
WORKDIR /app
COPY backend/requirements.txt backend/
COPY ai/nlp/requirements-runtime.txt ai/nlp/
RUN pip install --no-cache-dir torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir transformers==4.57.6 \
    && pip install --no-cache-dir -r backend/requirements.txt -r ai/nlp/requirements-runtime.txt && pip check
RUN mkdir -p /data /models \
    && python -c "from huggingface_hub import snapshot_download; snapshot_download('openai/clip-vit-large-patch14', allow_patterns=['*.json', '*.txt', 'model.safetensors'])" \
    && chown -R 1000:1000 /data /models
ENV HF_HUB_OFFLINE=1
COPY backend/*.py backend/
COPY ai/ ai/
COPY --from=visitor /ui/dist/ frontend/dist/
COPY --from=dashboard /ui/dist/ frontend/dist/operations/
USER 1000
EXPOSE 7860
CMD ["python", "-m", "backend.serve"]
