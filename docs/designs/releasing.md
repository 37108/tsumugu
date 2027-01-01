---
description: How Tsumugu's packages are versioned, published, and what pre-alpha means for anyone depending on them.
---

# Releasing

## What is published

The release workflow publishes `tsumugu` and the `tsumugu-*` packages under
`packages/`. The workspaces under `internal/` are private development tools.
Published packages must never depend on them at runtime.

`tests/workspace.test.ts` states the list of publishable packages explicitly, so
a workspace that became publishable by accident fails the suite rather than
appearing on the registry.

## One version for all of them

Every package moves together, on one version number, configured through
Changesets' `fixed` setting.

The packages are not independently useful yet. The CLI, the preset, the
renderers, the theme and the build adapter are one product split along
architectural lines. Independent versions would mean a matrix of
combinations nobody has tested. One version means "these were built and checked
together", which is the only claim currently worth making.

This is reconsidered when a package earns a reason to move on its own.

## Pre-alpha means 0.x

While the version starts with `0.`, **any release may break anything**. Public
APIs are earned, not declared: `docs/designs/principles.md` describes the path from
internal implementation to stable API, and nothing here has finished it.

A minor bump (`0.1.0` → `0.2.0`) is used for anything a consumer would notice; a
patch for fixes that do not change behaviour they could depend on. Neither is a
compatibility promise until the version reaches `1.0.0`.

## Breaking things on purpose

Pre-alpha earns the right to break, not the right to surprise. When a release
changes behaviour a consumer could have depended on:

- the changeset says **what breaks and what to do instead**, in the imperative
  ("rename `buildSite` to `createSite().result`"), because the changelog is the
  only migration guide a 0.x release gets;
- the bump is **minor**, never patch. `0.x` patches are safe by convention
  even where semver does not require it;
- diagnostic **codes** are part of the surface: a removed or renamed code is a
  breaking change, wording is not (`docs/designs/diagnostics.md` states this contract);
- where the old and new shape can coexist for one release, they do, and the old
  one says so in its documentation comment, but pre-alpha does not promise
  deprecation windows, and pretending otherwise would be a stability claim the
  version number contradicts.

There is no other announcement channel yet. The changelog is the communication,
which is one more reason changesets are written for the person upgrading rather
than the person who made the change.

## Preparing a release

1. For each user-visible change, run `npm run changeset` to record the release
   note and the version bump.
2. Merge the change into `main`. Changesets opens or updates a version pull request.
3. Review the package versions, internal dependency versions, changelogs and
   lockfile in that pull request.
4. Merge the version pull request. The release workflow runs the checks and
   publishes to npm.

`npm run version-packages` runs Changesets, synchronises the version displayed by
the CLI and refreshes `package-lock.json` with `npm install --package-lock-only`.

## npm authentication

The GitHub Actions workflow `release.yml` uses npm trusted publishing.
The `id-token: write` permission lets the job request an OIDC token, so it
needs no `NPM_TOKEN` secret. The provenance statement for each published package
identifies the commit and workflow that produced it.

### Adding a package

- Register the new package name on npm before merging the version pull request.
- If publishing the first version manually, run `npm run check` at the repository
  root, sign in to npm and run `npm publish --workspace=<package-name>`.
- In the package settings on npm, register `release.yml` in `37108/tsumugu` as
  the trusted publisher and allow direct publishing. Follow
  [npm's setup instructions](https://docs.npmjs.com/trusted-publishers/) to
  verify the first publish.

Changesets publishes each package separately. In `0.4.0` the CLI went live
before the MDX renderer was available, so users could not install the CLI.
If npm returns a 404 during publication, check authentication and the trusted
publisher settings for the affected package.

In `0.7.0` a manual release left `workspace:*` in published dependencies and
broke npm installs. Manifests now specify exact versions, and the workspace
tests compare each internal dependency with the version of its target package.

## Prepublish checks

`npm run release` runs `changeset publish` only after `vp run check` passes.
For each tarball produced by `npm pack`, `tests/packaging.test.ts` verifies that

- the tarball includes JavaScript and type declarations,
- sources, tests and intermediate build files are absent, and
- every path in `exports` and `bin` exists.

## Dependencies and provenance

`npm run sbom` uses `@cyclonedx/cyclonedx-npm` to write production dependencies
to `sbom.cyclonedx.json` in CycloneDX 1.7 format. The built-in `npm sbom` command
with `--omit=dev` omitted packages such as `esbuild` that are used both in
development and at runtime. The license checks in `tests/licenses.test.ts` use
the same CycloneDX report.

After publishing, run `npm audit signatures` to verify signatures and provenance.

## Maintainer checklist

- [ ] `npm run check` passes on `main`.
- [ ] Every user-visible change since the last release has a changeset.
- [ ] The version pull request's changelog reads as something a user can act on.
- [ ] `docs/designs/compatibility.md` still describes the supported runtimes.
- [ ] Anything newly public is deliberate: check the export lists in
      `tests/boundaries.test.ts` against what the release adds.
- [ ] Run `npm run sbom` and attach `sbom.cyclonedx.json` to the GitHub release.
- [ ] Merge the version pull request and watch the workflow publish.
- [ ] Install the published CLI in an empty directory and serve a document with
      it. The registry is the only place where a broken package is real.
