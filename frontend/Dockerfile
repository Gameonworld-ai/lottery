# Game client + admin panel in one image. Build context is the REPO ROOT
# (docker build -f frontend/Dockerfile .). The game is served at /, the
# admin panel at /admin/.

# --- Game ------------------------------------------------------------------
FROM node:24-alpine AS build
WORKDIR /app

# Accept build arguments
ARG VITE_API_BASE_URL
ARG VITE_SOCKET_URL
ARG VITE_APP_NAME
ARG VITE_FRONTEND_SECRET_KEY
ARG VITE_SOCKET_CORS_ORIGIN
ARG VITE_GAMEON_BACKEND_URL

# Set as environment variables for Vite build
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL
ENV VITE_APP_NAME=$VITE_APP_NAME
ENV VITE_FRONTEND_SECRET_KEY=$VITE_FRONTEND_SECRET_KEY
ENV VITE_SOCKET_CORS_ORIGIN=$VITE_SOCKET_CORS_ORIGIN
ENV VITE_GAMEON_BACKEND_URL=$VITE_GAMEON_BACKEND_URL

COPY frontend/package*.json ./
RUN npm install
COPY frontend/ .
RUN npm run build

# --- Admin panel -----------------------------------------------------------
# Talks to the same backend; the admin key is typed at login, never baked in.
FROM node:24-alpine AS admin-build
WORKDIR /admin
ARG VITE_API_BASE_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
COPY admin/package*.json ./
RUN npm ci
COPY admin/ .
RUN npm run build

# --- Serve with NGINX ------------------------------------------------------
FROM nginx:alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=admin-build /admin/dist /usr/share/nginx/html/admin
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
