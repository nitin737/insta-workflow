FROM node:22-bookworm-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    VIDEO_RENDERER_PORT=3002 \
    VIDEO_RENDERER_ARTIFACTS_DIR=/tmp/video-renderer \
    VIDEO_RENDERER_AUDIO_DIR=/app/assets/audio

WORKDIR /app

COPY package*.json ./
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && npm ci \
    && npx playwright install --with-deps chromium \
    && rm -rf /var/lib/apt/lists/*

COPY src ./src
COPY assets ./assets
RUN mkdir -p /tmp/video-renderer \
    && chown -R node:node /app /tmp/video-renderer /ms-playwright

USER node
EXPOSE 3002
CMD ["npm", "start"]
