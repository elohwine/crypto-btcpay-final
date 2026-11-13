## multi-stage Dockerfile for apps/frontend
# Build React app and serve with nginx

FROM node:20-alpine AS builder
WORKDIR /app/apps/frontend
ENV CI=true
ENV DISABLE_ESLINT_PLUGIN=true
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ARG REACT_APP_API_URL
ENV REACT_APP_API_URL=$REACT_APP_API_URL

# copy package files first for deps install cache
COPY apps/frontend/package.json ./package.json
COPY apps/frontend/package-lock.json* apps/frontend/yarn.lock* ./

# prefer npm if lockfile missing
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; elif [ -f yarn.lock ]; then yarn install; else npm install --no-audit --no-fund; fi

# copy source and build
COPY apps/frontend .
RUN npm run build

FROM nginx:stable-alpine
# Remove default nginx website
RUN rm -rf /usr/share/nginx/html/*
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/frontend/build /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
