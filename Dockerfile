FROM python:3.12-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8080 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN python -m pip install --no-cache-dir redis==8.2.1
COPY mesh mesh
COPY public public
USER 65532:65532
EXPOSE 8080
CMD ["python", "-m", "mesh.dev"]
