# Multi-stage build for PhotoSift

# Stage 1: Build frontend
FROM node:18-alpine AS frontend-builder
WORKDIR /app/frontend
COPY src/frontend/package*.json ./
RUN npm install
COPY src/frontend/ ./
RUN npm run build

# Stage 2: Production image (Debian Bookworm for full libheif + libde265 HEIC support)
FROM node:18-bookworm-slim
WORKDIR /app

# Install Sharp + HEIC dependencies BEFORE npm install so Sharp compiles with system libvips/libheif/libde265
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    build-essential \
    pkg-config \
    libvips-dev \
    libheif-dev \
    libde265-dev \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies (Sharp will compile against system libvips with HEIF/libde265 support)
COPY package*.json ./
ENV SHARP_IGNORE_GLOBAL_LIBVIPS=0
RUN npm install --omit=dev --build-from-source=sharp

# Copy backend source
COPY src/server/ ./src/server/

# Copy built frontend from previous stage
COPY --from=frontend-builder /app/frontend/build ./src/frontend/build

# Create volume mount points
RUN mkdir -p /app/data /target /input /duplicates

# Environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/photos.db
ENV TARGET_DIR=/target
ENV INPUT_DIR=/input
ENV DUPLICATES_DIR=/duplicates
ENV INDEXER_THROTTLE_MS=500
ENV HEIC_AUTO_CONVERT=false
ENV HEIC_CONVERT_QUALITY=90
ENV IMAGE_SCALE_DOWN=false
ENV IMAGE_MAX_DIMENSION=1920
ENV IMAGE_SCALE_QUALITY=85

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start application
CMD ["node", "src/server/index.js"]

# Made with Bob
