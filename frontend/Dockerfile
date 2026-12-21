FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

COPY . .

EXPOSE 8080

CMD ["./node_modules/.bin/vite", "--host", "0.0.0.0", "--port", "8080"]