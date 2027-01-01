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

## 開発環境

Node.js 24.11 以降の 24 系または 26 以上と npm を使います。
npm のバージョンはルートの `package.json` の `packageManager` で確認できます。

```bash
npm ci
npm run check
```

`npm run check` は全パッケージをビルドしてから `vp check` と `vp test` を実行します。
Vite+ はリポジトリにインストールされるため、個別のコマンドは `npm exec -- vp` から実行できます。

| コマンド                            | 用途                                          |
| ----------------------------------- | --------------------------------------------- |
| `npm run build`                     | CSS と全パッケージの JavaScript、型定義を生成 |
| `npm run format`                    | Oxfmt で整形                                  |
| `npm exec -- vp check`              | フォーマット、型情報を使った lint、型チェック |
| `npm exec -- vp lint packages/core` | core のみを lint                              |
| `npm test`                          | ビルド後に全テストを実行                      |
| `npm run test:watch`                | ビルド後にテストを監視モードで実行            |
| `npm run test:coverage`             | ビルド後にカバレッジを計測                    |
| `npm run check:boundaries`          | パッケージの依存関係と公開 API を確認         |
| `npm run docs`                      | このリポジトリのドキュメントをローカルで配信  |
| `npm run docs:build`                | GitHub Pages 用のサイトを生成                 |
| `npm run bench`                     | サイトのビルドと再ビルドにかかる時間を計測    |
| `npm run clean`                     | 各パッケージのビルド結果を削除                |

`shell.css` と `theme.css` を編集したら `npm run styles` で `stylesheet.ts` を更新し、生成結果もコミットします。
Tailwind CSS は開発時だけ使い、配信する HTML に生成済みの CSS を埋め込みます。

## CI

Linux でビルド、静的チェック、依存関係の検査、カバレッジ付きテストを実行します。
Linux で成功したら macOS と Windows でもビルドとテストを実行します。
パッケージ間の import は `dist/` の型定義を参照するため、ビルドは静的チェックより先に実行します。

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
