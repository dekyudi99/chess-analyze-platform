FROM python:3.11-slim

# Install Stockfish Linux binary dari repository Debian/Ubuntu
RUN apt-get update && \
    apt-get install -y --no-install-recommends stockfish && \
    rm -rf /var/lib/apt/lists/* && \
    if [ ! -f /usr/games/stockfish ] && command -v stockfish >/dev/null 2>&1; then \
        mkdir -p /usr/games && ln -sf "$(command -v stockfish)" /usr/games/stockfish; \
    fi

ENV STOCKFISH_PATH="/usr/games/stockfish"
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Install Python dependencies
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

# Download ringan model Piper TTS Bahasa Indonesia offline ke image
RUN mkdir -p ./backend/tts_models && \
    python -m piper.download_voices --data-dir ./backend/tts_models id_ID-news_tts-medium

# Copy kode backend dan frontend
COPY backend ./backend
COPY frontend ./frontend

WORKDIR /app/backend

EXPOSE 8000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
