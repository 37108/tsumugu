import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseSync, Visitor } from "vite-plus";

import { toPosixPath } from "./paths.js";
// listFiles is a general directory walk that happens to live beside the
// temporary-directory helpers; it is reused here rather than duplicated.
import { listFiles } from "./temporary-directory.js";

/** A module specifier appearing in a source file. */
export interface ImportReference {
  readonly specifier: string;
  /** 1-based line number, so failures can be opened directly in an editor. */
  readonly line: number;
}

export async function readImportReferences(
  file: string,
): Promise<ImportReference[]> {
  const text = await readFile(file, "utf8");
  const { program, errors } = parseSync(file, text);
  if (errors.length > 0) {
    throw new Error(`Cannot parse ${file}: ${errors[0]?.message}`);
  }

  const references: ImportReference[] = [];
  function record(source: { value: string; start: number }) {
    references.push({
      specifier: source.value,
      line: text.slice(0, source.start).split("\n").length,
    });
  }

  new Visitor({
    ImportDeclaration: ({ source }) => record(source),
    ExportAllDeclaration: ({ source }) => record(source),
    ExportNamedDeclaration: ({ source }) => {
      if (source) record(source);
    },
    TSImportType: ({ source }) => record(source),
    TSExternalModuleReference: ({ expression }) => record(expression),
    ImportExpression: ({ source }) => {
      if (source.type === "Literal" && typeof source.value === "string") {
        record({ value: source.value, start: source.start });
      }
    },
  }).visit(program);
  return references;
}

/**
 * Lists the TypeScript sources of a package, as absolute paths, excluding test
 * files. Boundary rules constrain what ships, and tests do not ship.
 */
export async function listSourceFiles(
  packageDirectory: string,
): Promise<string[]> {
  const sourceDirectory = path.join(packageDirectory, "src");
  const relative = await listFiles(sourceDirectory);

  return relative
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .map((file) => path.join(sourceDirectory, ...toPosixPath(file).split("/")));
}
