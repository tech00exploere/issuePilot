FROM node:22-alpine AS base
WORKDIR /app

COPY package.json ./
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@issuepilot/api

COPY apps/api ./apps/api
RUN npm run build --workspace=@issuepilot/api

EXPOSE 4000
CMD ["npm", "run", "start", "--workspace=@issuepilot/api"]
