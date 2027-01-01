# 11. Use npm workspaces and Vite+ for development and release builds

- **Status:** Accepted (Node.js baseline superseded by [ADR 12](0012-node-26.md))
- **Date:** 2027-01-01
- **Supersedes:** The development tooling and package management decisions in [ADR 1](0001-runtime-and-package-compatibility.md).

## Context

Publishing relied on pnpm to replace `workspace:*` with version numbers when
packing each package. A manual npm publish once left the protocol in a published
manifest, which prevented users from installing the CLI.

The lint rules require type information, and the tests exercise the built CLI.
The build must also produce declarations for each public entry point.

## Decision

- Use npm workspaces for installation and npm for publication. Pin dependencies
  between published packages to exact versions and update them with Changesets.
- Configure `vp check`, `vp test` and `vp pack` in the root `vite.config.ts`.
- Continue to publish ESM packages for Node.js 24.0.0 and later.

## Consequences

The versions in each manifest are ready to publish without rewriting. npm can
hoist Preact and its server renderer to different directories, so the MDX
renderer resolves their installation paths separately.

Vite+ sets the minimum Node.js version for development. Published packages have
no runtime dependency on Vite+. Using Vite+ for builds and tests as well as
formatting and linting keeps the configuration in one place and preserves the
existing output paths.
