FROM node:22-alpine AS base
WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@issuepilot/shared --workspace=@issuepilot/api

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@issuepilot/shared && npm run build --workspace=@issuepilot/api

EXPOSE 4000
CMD ["npm", "run", "start", "--workspace=@issuepilot/api"]
