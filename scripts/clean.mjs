import { globSync, rmSync } from "node:fs";

for (const dir of globSync("packages/*/dist")) {
  rmSync(dir, { recursive: true, force: true });
}
