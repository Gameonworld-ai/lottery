# Admin panel: build with Vite, serve with NGINX
FROM node:24-alpine AS build
WORKDIR /app
ARG VITE_API_BASE_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Normally the admin ships inside the game image (frontend/Dockerfile) at
# /admin/. This standalone image serves it at the same path.
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html/admin
RUN printf 'server {\n  listen 80;\n  root /usr/share/nginx/html;\n  absolute_redirect off;\n  location = / { return 302 /admin/; }\n  location = /admin { return 301 /admin/; }\n  location /admin/ { try_files $uri $uri/ /admin/index.html; }\n}\n' > /etc/nginx/conf.d/default.conf \
  && printf 'User-agent: *\nDisallow: /\n' > /usr/share/nginx/html/robots.txt
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
