# Frontend Dockerfile (build + NGINX serve) 
FROM node:24-alpine as build
WORKDIR /app
#
# Accept build arguments
ARG VITE_API_BASE_URL
ARG VITE_SOCKET_URL
ARG VITE_APP_NAME
ARG VITE_FRONTEND_SECRET_KEY
ARG VITE_SOCKET_CORS_ORIGIN

# Set as environment variables for Vite build
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL
ENV VITE_APP_NAME=$VITE_APP_NAME
ENV VITE_FRONTEND_SECRET_KEY=$VITE_FRONTEND_SECRET_KEY
ENV VITE_SOCKET_CORS_ORIGIN=$VITE_SOCKET_CORS_ORIGIN

COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Serve with NGINX
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]


#dev