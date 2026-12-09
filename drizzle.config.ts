import { createRequire } from "node:module";
import { resolve } from "node:path";
import type { loadEnvConfig as LoadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

const configRequire = createRequire(resolve(process.cwd(), "drizzle.config.ts"));
const nextEnv = configRequire("@next/env") as {
  loadEnvConfig: typeof LoadEnvConfig;
};
nextEnv.loadEnvConfig(process.cwd());

export default defineConfig({
  schema: "./src/lib/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
