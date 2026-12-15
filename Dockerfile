FROM node:22-bookworm-slim AS dashboard
WORKDIR /ui
COPY frontend/src/operations/package*.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY frontend/src/operations/ ./
RUN npm run build -- --base=/operations/

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DB_PATH=/data/nidaa.db USE_FIXTURES=false PORT=8000
WORKDIR /app
COPY backend/requirements.txt backend/
ARG WITH_CLIP=false
RUN if [ "$WITH_CLIP" = true ]; then pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir transformers==4.57.6; fi
RUN pip install --no-cache-dir -r backend/requirements.txt && pip check \
    && mkdir -p /data && chown 10001:10001 /data
COPY backend/*.py backend/
COPY ai/ ai/
COPY --from=dashboard /ui/dist/ frontend/dist/operations/
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=6s --start-period=10s --retries=3 CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:'+os.environ['PORT']+'/api/v1/health',timeout=5)"
CMD ["python", "-m", "backend.serve"]
