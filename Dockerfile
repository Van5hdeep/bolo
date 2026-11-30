# Bolo Register: production build served by `vite preview`, which also serves the /api routes.
FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV HOST=0.0.0.0
EXPOSE 3000

# No keys are needed to start. If GNANI_API_KEY / GEMINI_API_KEY are not set, the app runs in basic mode.
CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "3000", "--strictPort"]
