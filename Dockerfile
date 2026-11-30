FROM python:3.12-slim
WORKDIR /app
COPY server.py ./server.py
COPY static ./static
ENV PORT=10000 PYTHONUNBUFFERED=1
EXPOSE 10000
CMD ["python", "server.py"]
