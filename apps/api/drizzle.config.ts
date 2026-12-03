import { config as loadDotenv } from 'dotenv';
import { defineConfig } from 'drizzle-kit';
import * as path from 'path';

loadDotenv({ path: path.resolve(__dirname, '../../.env') });
loadDotenv({ path: path.resolve(__dirname, '.env'), override: true });

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://issuepilot:issuepilot_dev_password@localhost:5432/issuepilot',
  },
});
