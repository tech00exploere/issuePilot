FROM node:22-alpine AS base
WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/

RUN npm install --workspace=@issuepilot/shared --workspace=@issuepilot/web

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

RUN npm run build --workspace=@issuepilot/shared && npm run build --workspace=@issuepilot/web

EXPOSE 3000
CMD ["npm", "run", "start", "--workspace=@issuepilot/web"]
