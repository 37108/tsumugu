# Compatibility policy

## Status

This policy applies to the pre-alpha implementation. It is deliberately narrow:
carrying compatibility code before users exist costs more than it protects.

Everything below describes what the repository requires and enforces **today**.
Where something is stated but not yet verified, that is said explicitly.

[ADR 1](../decisions/0001-runtime-and-package-compatibility.md) records the
runtime baseline. [ADR 11](../decisions/0011-npm-and-vite-plus.md) covers
development tools and package management.

## Node.js

- Published packages support Node.js 24.0.0 and later.
- Development and testing require Node.js 24.11 or later on the 24.x line, or Node.js 26 or later.
- CI runs on Node.js 24.x.

Vite+ sets the minimum Node.js version for development. Published packages do
not load Vite+ at runtime.

## Module format

**Tsumugu is ESM-only.** Every package declares `"type": "module"` and ships no
CommonJS entry point.

There is no dual-package build and none is planned. A dual build doubles the
compiled surface, doubles the test matrix, and reintroduces the dual-package
hazard where a consumer can load two copies of the same module with separate
state.

CommonJS consumers are not locked out: Node.js can `require()` an ES module
graph. Verified on Node.js 26.5.0:

```console
$ node main.cjs
require(esm) works: from esm
```

If a real consumer appears that this does not cover, the decision can be
revisited with evidence. Speculative dual publishing will not be added.

## Package manager

The `packageManager` field in the root manifest specifies npm 11.21.3 for
development. The root `.npmrc` disables install scripts and limits new dependency
resolutions to versions published at least 21 days ago.

CI runs `npm ci` to reproduce the versions in `package-lock.json`. When changing
dependencies, run `npm install` and commit the updated lockfile.

## Operating systems

| Platform      | Status                              | Covered by CI                    |
| ------------- | ----------------------------------- | -------------------------------- |
| Linux (x64)   | supported, primary development host | every gate, on every push and PR |
| macOS (arm64) | supported                           | build and tests                  |
| Windows (x64) | supported                           | build and tests                  |

Tsumugu is a documentation server: it touches path normalization, file watching,
and process signals, all of which differ across these platforms. They are
treated as first-class targets rather than as ports.

Formatting, linting and type checking run only on Linux. They cannot produce a
different answer per platform, so running them three times would buy nothing.
The suites that can differ across platforms cover temporary directories, path
separators, and child processes. They run on all three operating systems.

Windows path, process and file-watching behaviour was hardened under issue #72,
which is closed. Anything found beyond that baseline is a new issue.

Behaviour is **not** guaranteed on network file systems, mobile environments, or
embedded runtimes.

## Other JavaScript runtimes

| Runtime | Status            |
| ------- | ----------------- |
| Bun     | **not supported** |
| Deno    | **not supported** |

These are not "experimental" and not "planned". They are outside the supported
set. Supporting a second runtime means independently testing file-system
watching, path handling, and HTTP behaviour on it; doing that before the Node.js
implementation is proven would weaken the implementation that actually has
users.

This may be reconsidered through an RFC once the Node.js implementation is
stable. Until an RFC is accepted, a bug that reproduces only on Bun or Deno is
out of scope.

## Upgrade and deprecation expectations

**During pre-alpha**, every value on this page may change in any release. No
compatibility guarantee is offered. Changes are recorded in the release notes.

### After the first stable release

- Raising the minimum Node.js major version is a breaking change and requires a
  major version bump.
- The minimum is raised when the current minimum line reaches end of life, or
  earlier if a specific capability justifies it, with the reason stated.
- Dropping a supported operating system requires an RFC.
- Development tooling, including TypeScript and Vitest, may be upgraded at any time,
  because it is not part of the published surface.
- The pinned npm version may be raised at any time, but contributors notice it,
  so it is called out in the changelog.

## What enforces this policy

A policy that only exists in prose drifts. These are the mechanisms:

| Rule                       | Mechanism                                | Effect                                                                         |
| -------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ |
| Minimum Node.js version    | `engines.node` plus `engine-strict=true` | `npm install` exits 1 on an older runtime                                      |
| Pinned package manager     | `packageManager`                         | records the npm version for contributors                                       |
| ESM-only                   | `tests/compatibility.test.ts`            | fails if a package is not `"type": "module"` or exposes a CommonJS entry point |
| Metadata matches this page | `tests/compatibility.test.ts`            | fails if the manifests and this document disagree                              |

The operating-system matrix is implemented in `.github/workflows/ci.yml`, and
`tests/workflows.test.ts` asserts the workflow's own invariants: every
third-party action pinned to a commit, `npm ci` on every install,
read-only permissions, no repository secret, and no step calling a script the
root manifest does not define.

## Source formats

`.md` and `.markdown` (CommonMark plus GFM tables and YAML front matter),
`.mdx` (the same, with MDX syntax parsed without execution by default; see
[ADR 6](../decisions/0006-mdx-without-execution.md), and
[ADR 7](../decisions/0007-operator-opt-in-trust.md) for what `--trust`
changes), and `.html` / `.htm` (full documents and fragments). Anything else
beside the documents is an asset.

## Browsers

The pages Tsumugu produces target **the current and previous major release of
each evergreen browser**: Chrome and Edge, Firefox, and Safari. There is no
pinned version list to go stale. "Two majors back" is the policy, evaluated
when a feature is chosen.

What the output actually requires, and where it degrades:

| Feature                                          | Used for                                             | Without it                                                                   |
| ------------------------------------------------ | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| CSS grid, custom properties, `:focus-visible`    | the shell's layout and focus styling                 | the page is unreadable below this floor; all have broad support              |
| `prefers-color-scheme`, `prefers-reduced-motion` | dark mode, motion removal                            | light mode, default motion                                                   |
| `color-mix()`, `text-wrap: balance`, `dvh`       | link underlines, heading wrap, sticky sidebar height | slightly plainer rendering; nothing breaks                                   |
| `EventSource`, `fetch`, `navigator.clipboard`    | live reload, search, the copy control                | the page still reads; search falls back to `/search`; no copy button appears |

The split is deliberate: everything above the first row is decoration or
enhancement, so an older browser gets a plainer page rather than a broken one.
JavaScript features stay behind the same line. The scripts are progressive
enhancement everywhere they run (ADRs 3 and 4).

**Automated cross-browser tests do not exist yet.** The suite drives real HTTP
and a DOM (jsdom), which catches markup and protocol regressions but proves
nothing about rendering engines. Running Playwright across three engines is
deferred until the UI stops changing weekly. Until then, the manual review in
`docs/designs/accessibility.md` is the cross-browser check, and this table is the
contract a report can cite.
