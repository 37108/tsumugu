# Contributing to Tsumugu

Thank you for considering a contribution to Tsumugu.

Tsumugu is intentionally conservative about architecture and public APIs. The project values working vertical slices, explicit boundaries, measurable behavior, and plain-file portability over speculative abstraction.

## Before contributing

Please read:

- `README.md`
- `docs/designs/principles.md`
- `docs/designs/architecture/index.mdx`
- `docs/designs/architecture/workspaces.mdx`
- `docs/designs/compatibility.md`
- `docs/designs/testing.md`
- `docs/designs/diagnostics.md`
- `docs/designs/accessibility.md`
- `docs/designs/composition.md`
- `docs/designs/machine-readable.md`
- `docs/designs/releasing.md`
- `docs/designs/development-mode.md`
- `docs/designs/performance.md`
- `docs/designs/security-model.md`
- the relevant Architecture Decision Records in `docs/decisions/`

## Development status

Tsumugu is currently experimental and pre-alpha. Internal APIs may change freely. No API should be treated as stable unless it is explicitly documented as public and stable.

## Development setup

Use Node.js 26 or later.
The `packageManager` field in the root `package.json` specifies the npm version.

```bash
npm ci
npm run check
```

`npm run check` builds all packages, then runs `vp check` and `vp test`.
Use `npm exec -- vp` to run individual Vite+ commands from the local installation.

| Command                             | Purpose                                                         |
| ----------------------------------- | --------------------------------------------------------------- |
| `npm run build`                     | Generate CSS, JavaScript and type declarations for all packages |
| `npm run format`                    | Format files with Oxfmt                                         |
| `npm exec -- vp check`              | Check formatting, run type-aware lint rules and check types     |
| `npm exec -- vp lint packages/core` | Lint the core package                                           |
| `npm test`                          | Build and run all tests                                         |
| `npm run test:watch`                | Build and start the test runner in watch mode                   |
| `npm run test:coverage`             | Build and run the tests with coverage                           |
| `npm run check:boundaries`          | Check package dependencies and public exports                   |
| `npm run docs`                      | Serve the documentation locally                                 |
| `npm run docs:build`                | Build the site for GitHub Pages                                 |
| `npm run bench`                     | Measure initial and incremental site build times                |
| `npm run clean`                     | Remove package build output                                     |

After editing `shell.css` or `theme.css`, run `npm run styles` and commit the
updated `stylesheet.ts`. Tailwind CSS runs only during development. The generated
HTML includes the compiled CSS inline.

## CI

Linux runs the build, static checks, dependency boundary tests and the full test
suite with coverage. Once those checks pass, macOS and Windows build the packages
and run the tests. The build runs first because cross-package imports resolve
to the declarations in `dist/`.

When changing an action version, run [`gh actions-lock`](https://github.com/github/gh-actions-lock)
and commit `.github/workflows/actions.lock` with the workflow. Run
`gh actions-lock --verify` to check the pinned commits.

## Contribution workflow

1. Search existing issues and discussions before proposing new work.
2. Open or select an issue with a clear problem statement and acceptance criteria.
3. Keep each pull request focused on one coherent change.
4. Add or update tests for behavioral changes.
5. Update documentation when behavior, architecture, or user-facing expectations change.
6. Add a changeset when the change affects a publishable package: `npm run changeset`. See [`docs/designs/releasing.md`](docs/designs/releasing.md).

## Design expectations

Contributions should preserve these principles:

- zero configuration for common cases;
- convention over configuration;
- the file system as the source of truth;
- plain files forever;
- HTML as a first-class input;
- small core and strong package boundaries;
- explicit composition instead of hidden discovery;
- no unrestricted lifecycle hooks;
- package-owned configuration;
- stable public APIs earned through real usage.

Before adding a new concept, configuration field, extension category, hook, or public export, explain why existing composition cannot solve the problem.

The ADR process lives in [`docs/decisions/index.md`](docs/decisions/index.md);
the RFC process in [`docs/rfcs/index.md`](docs/rfcs/index.md).

## When an RFC is required

An RFC is required for:

- a new or changed public API;
- a breaking public API change;
- a new extension category or lifecycle;
- a new core configuration field;
- publishing the Semantic AST or Virtual Tree as stable APIs;
- changing the plugin model;
- changing the security or trust model;
- changing package boundaries;
- adding a substantial feature to core;
- officially supporting a new source format.

Internal refactors, bug fixes, tests, documentation corrections, and behavior-preserving performance improvements normally do not require an RFC.

## Public API policy

An API becomes public only after implementation and usage evidence show that
the boundary holds.

The expected progression is:

```text
Idea
  ↓
Internal implementation
  ↓
Use by core or official packages
  ↓
Evidence from real usage
  ↓
RFC review
  ↓
Stable public API
```

Do not export an internal type or function solely because it may be useful later.

## Dependency policy

Every new runtime dependency should be justified in the pull request:

- the problem it solves;
- why platform APIs or an existing dependency are insufficient;
- maintenance and security status;
- runtime and dependency-graph cost;
- ESM and TypeScript support;
- how difficult replacement would be.

Parser-specific AST types must not leak into Tsumugu's public APIs.

## Definition of done

A change is complete when:

- behavior is covered by meaningful tests;
- type checking, linting, tests, and builds pass;
- documentation reflects the behavior;
- architecture boundaries remain intact;
- errors are actionable;
- security implications have been considered;
- performance claims are measured;
- no unrelated refactor is included;
- no internal package is accidentally exported.

## Review expectations

Reviews should focus on correctness, user impact, security, maintainability, architectural fit, and test quality. Be direct about technical risks while remaining respectful toward contributors.

## Generated code and filler

Do not submit large amounts of placeholder code, unused abstractions, speculative interfaces, or generated documentation that has not been reviewed for accuracy. A small working vertical slice is preferred over a broad nonfunctional skeleton.
