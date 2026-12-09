import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Service tests run against a separate SQLite DB (prisma/test.db), recreated once per run; files run serially.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    globalSetup: ["./tests/global-setup.ts"],
    env: {
      DATABASE_URL: "file:./test.db",
      SESSION_SECRET: "unit-test-only-secret-not-used-anywhere-else-0123456789",
    },
  },
});
