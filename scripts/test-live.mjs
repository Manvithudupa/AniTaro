import { spawnSync } from "node:child_process";
import path from "node:path";

// Explicit opt-in: this command is the only place the live suite runs.
process.env.KENJITSU_LIVE = "1";

const vitest = path.resolve("node_modules/vitest/vitest.mjs");
const result = spawnSync(
  process.execPath,
  [vitest, "run", "src/lib/kenjitsu/__tests__/live.test.ts"],
  { stdio: "inherit", env: process.env }
);

if (result.error) {
  console.error(result.error);
}
process.exit(result.status ?? 1);
