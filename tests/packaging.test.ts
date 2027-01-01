import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { repositoryRoot } from "./helpers/paths.js";
import {
  readWorkspaceManifests,
  type WorkspaceManifest,
} from "./helpers/workspace-manifests.js";

interface PackedManifest {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
}

let manifests: readonly WorkspaceManifest[];
let packDirectory: string;

/** Files inside a packed tarball, without the `package/` prefix npm adds. */
const contents = new Map<string, readonly string[]>();
const packed = new Map<string, PackedManifest>();

function run(
  command: string,
  args: readonly string[],
  cwd: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    // On Windows, npm uses a .cmd shim, and Node refuses to spawn a
    // .cmd without a shell. tar is a real executable everywhere.
    const shell = process.platform === "win32" && command === "npm";

    execFile(command, [...args], { cwd, shell }, (error, stdout, stderr) => {
      if (error === null) {
        resolve(stdout);
      } else {
        reject(
          new Error(`${command} failed: ${stderr || stdout}`, { cause: error }),
        );
      }
    });
  });
}

beforeAll(async () => {
  manifests = (await readWorkspaceManifests()).filter(
    (manifest) => !manifest.isPrivate,
  );
  packDirectory = await mkdtemp(path.join(tmpdir(), "tsumugu-pack-"));

  await run(
    "npm",
    ["pack", "--workspace=./packages", "--pack-destination", packDirectory],
    repositoryRoot,
  );

  for (const file of await readdir(packDirectory)) {
    const json = await run(
      "tar",
      ["-xOf", file, "package/package.json"],
      packDirectory,
    );
    const manifest = JSON.parse(json) as PackedManifest;
    packed.set(manifest.name, manifest);
    const listing = await run("tar", ["-tf", file], packDirectory);
    contents.set(
      manifest.name,
      listing
        // Windows tar ends its lines with \r\n, and a stray \r makes every
        // file name compare unequal to itself.
        .split(/\r?\n/u)
        .filter((line) => line.trim() !== "")
        .map((line) => line.replace(/^package\//u, ""))
        .sort(),
    );
  }
}, 120_000);

afterAll(async () => {
  await rm(packDirectory, { recursive: true, force: true });
});

function tarballFor(manifest: WorkspaceManifest): readonly string[] {
  const files = contents.get(manifest.name);
  if (files === undefined) {
    throw new Error(`no tarball was produced for ${manifest.name}`);
  }
  return files;
}

/** Every string reachable inside a manifest field, however it is nested. */
function pathsIn(value: unknown): readonly string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.values(value as Record<string, unknown>).flatMap((entry) =>
    pathsIn(entry),
  );
}

describe("published packages", () => {
  it("packs every publishable package", () => {
    expect(manifests.length).toBeGreaterThan(0);
    expect(contents.size).toBe(manifests.length);
  });

  it("packs matching versions and installable internal dependencies", () => {
    for (const manifest of manifests) {
      const published = packed.get(manifest.name);
      expect(published?.version, manifest.name).toBe(manifest.version);
      expect(published?.dependencies ?? {}, manifest.name).toEqual(
        Object.fromEntries(manifest.dependencies),
      );
      for (const [name, range] of Object.entries(
        published?.dependencies ?? {},
      )) {
        expect(range).not.toMatch(/^workspace:/);
        if (packed.has(name)) {
          expect(range, `${manifest.name} -> ${name}`).toBe(
            packed.get(name)?.version,
          );
        }
      }
    }
  });

  it("ships the build output", () => {
    for (const manifest of manifests) {
      const files = tarballFor(manifest);

      expect(
        files.some((file) => file.startsWith("dist/") && file.endsWith(".js")),
        manifest.name,
      ).toBe(true);
      expect(
        files.some((file) => file.endsWith(".d.ts")),
        manifest.name,
      ).toBe(true);
    }
  });

  it("ships no sources, tests or build state", () => {
    for (const manifest of manifests) {
      const files = tarballFor(manifest);

      for (const file of files) {
        expect(file.startsWith("src/"), `${manifest.name}: ${file}`).toBe(
          false,
        );
        expect(file.endsWith(".test.js"), `${manifest.name}: ${file}`).toBe(
          false,
        );
        expect(file.endsWith(".tsbuildinfo"), `${manifest.name}: ${file}`).toBe(
          false,
        );
      }
    }
  });

  it("ships the manifest, which is what a consumer resolves through", () => {
    for (const manifest of manifests) {
      expect(tarballFor(manifest), manifest.name).toContain("package.json");
    }
  });

  it("declares every entry point it advertises", () => {
    for (const manifest of manifests) {
      const files = tarballFor(manifest);
      const exports = manifest.fields.get("exports");

      // Every path the exports map advertises must exist in the tarball, or
      // the package resolves to nothing the moment it is installed.
      for (const value of pathsIn(exports)) {
        expect(files, `${manifest.name}: ${value}`).toContain(
          value.replace(/^\.\//u, ""),
        );
      }
    }
  });

  it("names a binary that is in the tarball", () => {
    for (const manifest of manifests) {
      const bin = manifest.fields.get("bin");
      if (typeof bin !== "object" || bin === null) {
        continue;
      }

      for (const value of pathsIn(bin)) {
        expect(tarballFor(manifest), `${manifest.name}: ${value}`).toContain(
          value.replace(/^\.\//u, ""),
        );
      }
    }
  });
});
