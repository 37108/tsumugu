# tsumugu-build

## 0.13.0

### Minor Changes

- 416d3df: Upgrade to Node.js 26 or later before installing this release. All Tsumugu packages now require Node.js 26.

### Patch Changes

- Updated dependencies [416d3df]
  - tsumugu-core@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies [250f1a1]
- Updated dependencies [250f1a1]
  - tsumugu-core@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [05bb3a8]
  - tsumugu-core@0.11.0

## 0.10.0

### Minor Changes

- 34d2a8a: Fail static builds when diagnostics cross the configured severity threshold.

  `tsumugu build` now exits with code 3 after printing a completed report that
  contains an error or fatal diagnostic. Pass `--fail-on-warnings` to apply the
  same policy to warnings. Static build reports now include page diagnostics so
  programmatic callers can apply their own policy without the build API throwing.

### Patch Changes

- tsumugu-core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [0891f49]
  - tsumugu-core@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [86da6c8]
  - tsumugu-core@0.8.0

## 0.7.1

### Patch Changes

- tsumugu-core@0.7.1

## 0.7.0

### Patch Changes

- Updated dependencies [69b26f8]
  - tsumugu-core@0.7.0

## 0.6.1

### Patch Changes

- Updated dependencies [21f878a]
  - tsumugu-core@0.6.1

## 0.6.0

### Patch Changes

- Updated dependencies [7310ed3]
  - tsumugu-core@0.6.0

## 0.5.0

### Minor Changes

- 8ffdea5: Add explicit locale scopes to `dev`, `build`, and the programmatic build API.
  `--locales ja,en-US` maps named direct child directories to isolated route,
  navigation, search, and export scopes while documents outside them remain at
  the shared root. `--lang` controls the shared scope's HTML language. Core also
  exports locale canonicalization and directory validation for adapters.

### Patch Changes

- Updated dependencies [8ffdea5]
  - tsumugu-core@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies [35ef93f]
  - tsumugu-core@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [a8241db]
- Updated dependencies [b74b4a1]
- Updated dependencies [17ae6bf]
  - tsumugu-core@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies [bd52a0b]
  - tsumugu-core@0.3.1

## 0.3.0

### Minor Changes

- de762cf: `tsumugu build --base /repo` publishes under a subpath, which is what a
  GitHub Pages project site is. Navigation, the search form and index, the
  generated pages, root-relative links the authors wrote, and every
  machine-readable export carry the prefix; routes stay unprefixed internally,
  and the page client reads the base from one meta tag so its hash never
  changes.

### Patch Changes

- Updated dependencies [de762cf]
  - tsumugu-core@0.3.0

## 0.2.0

### Minor Changes

- 91060dc: The sidebar disclosure starts closed on narrow screens (the wide layout is
  unaffected), `tsumugu build` reports the size of what it wrote, and front
  matter keys one slip away from a known key (`hiden`, `titel`) get a warning
  naming the key they were probably reaching for.

### Patch Changes

- Updated dependencies [91060dc]
- Updated dependencies [d71e12b]
- Updated dependencies [42d86f2]
  - tsumugu-core@0.2.0

## 0.1.0

### Minor Changes

- a06ff82: First pre-alpha release.

  `tsumugu dev` serves a directory of Markdown and HTML files with navigation, a
  table of contents, heading anchors, syntax highlighting, search, static assets,
  generated landing and error pages, and watch-driven rebuilds with live reload.
  `tsumugu build` writes the same site to a directory with clean URLs.

  Nothing here is a stable API. While the version starts with `0.`, any release
  may change anything: see `docs/designs/releasing.md`.

### Patch Changes

- Updated dependencies [a06ff82]
  - tsumugu-core@0.1.0
