import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { repositoryRoot } from "./helpers/paths.js";

/**
 * Licenses Tsumugu may redistribute under.
 *
 * All are permissive and MIT-compatible. Adding one is a deliberate act with
 * a review: notably, any `GPL`, `LGPL`, `AGPL`, `SSPL` or `BUSL` entry is a
 * conversation, not an addition.
 */
const allowed = new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "0BSD",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "CC0-1.0",
  "Unlicense",
]);

interface Component {
  name: string;
  version: string;
  licenses?: { license?: { id?: string }; expression?: string }[];
}

let components: Component[];

beforeAll(async () => {
  const { stdout } = await promisify(execFile)(
    "npm",
    ["run", "--silent", "sbom", "--", "--output-file", "-"],
    { cwd: repositoryRoot, shell: process.platform === "win32" },
  );
  const sbom = JSON.parse(stdout) as {
    specVersion: string;
    components: Component[];
  };
  expect(sbom.specVersion).toBe("1.7");
  components = sbom.components;
}, 60_000);

describe("production dependency licenses", () => {
  it("includes production dependencies shared with dev tools", () => {
    const names = components.map(({ name }) => name);
    expect(names).toEqual(
      expect.arrayContaining(["esbuild", "yaml", "preact"]),
    );
    expect(names).not.toContain("vite-plus");
  });

  it("ships nothing outside the allowed list", () => {
    const violations = components.flatMap(({ name, version, licenses }) => {
      if (!licenses?.length) return [`${name}@${version}: unknown`];
      return licenses
        .map((entry) => entry.license?.id ?? entry.expression ?? "unknown")
        .filter((license) => !allowed.has(license))
        .map((license) => `${name}@${version}: ${license}`);
    });

    expect(violations).toEqual([]);
  });
});
