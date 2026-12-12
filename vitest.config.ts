import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // tests/node_guard.cjs: sin .env/.secrets reales y sin Internet, también en los procesos hijos.
    setupFiles: ["tests/guard-setup.ts"],
    env: { OPS_LOG_LEVEL: "silent", OPS_AGENT_CONFIG_PATH: "tests/no-config.env", NODE_OPTIONS: `--require "${resolve("tests/node_guard.cjs").replaceAll("\\", "/")}"` },
    include: ["tests/**/*.test.{ts,tsx}"],
    coverage: { reporter: ["text", "json-summary"] },
  },
});
