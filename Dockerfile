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
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DB_PATH=/data/nidaa.db USE_FIXTURES=false PORT=8000 \
    HF_HOME=/models HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_XET=1
WORKDIR /app
ENV NIDAA_OWNER_ONLY=true
COPY backend/requirements.txt backend/
COPY ai/nlp/requirements-runtime.txt ai/nlp/
# M05 visual recognition needs PyTorch + Transformers (large). Default on so the image recognises
# landmarks; build with --build-arg WITH_CLIP=false for a light GPS-only image.
ARG WITH_CLIP=true
RUN if [ "$WITH_CLIP" = true ]; then pip install --no-cache-dir torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir transformers==4.57.6; fi
RUN pip install --no-cache-dir -r backend/requirements.txt -r ai/nlp/requirements-runtime.txt && pip check \
    && mkdir -p /data /models && chown 10001:10001 /data /models
RUN pip install --no-cache-dir opencv-python-headless==4.13.0.92 && python -c "import cv2"
COPY backend/*.py backend/
COPY ai/ ai/
COPY --from=visitor /ui/dist/ frontend/dist/
COPY --from=dashboard /ui/dist/ frontend/dist/operations/
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=6s --start-period=10s --retries=3 CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:'+os.environ['PORT']+'/api/v1/health',timeout=5)"
CMD ["python", "-m", "backend.serve"]
