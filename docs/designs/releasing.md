---
description: How Tsumugu's packages are versioned, published, and what pre-alpha means for anyone depending on them.
---

# Releasing

## What is published

公開対象は `packages/` 以下の `tsumugu` と `tsumugu-*` です。
`internal/` workspaces never are: they are development tooling, and a consumer
installing a published package must never end up needing one.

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

## リリースの準備

1. 利用者に影響する変更には `npm run changeset` で変更内容とバージョンの上げ方を記録します。
2. `main` にマージすると Changesets がバージョン更新用の PR を作成または更新します。
3. PR で全パッケージのバージョン、内部依存、変更履歴、ロックファイルを確認します。
4. バージョン更新用の PR をマージすると、リリース用のワークフローが検査後に npm へ公開します。

`npm run version-packages` は Changesets でバージョンを更新し、CLI が表示するバージョンを同期します。
続けて `npm install --package-lock-only` で `package-lock.json` を更新します。

## npm の認証

GitHub Actions の `release.yml` が npm の Trusted Publishing を使います。
`id-token: write` で発行した OIDC トークンを使うため、GitHub の Secrets に `NPM_TOKEN` は不要です。
公開したパッケージにはコミットとワークフローを示す provenance が付きます。

### 新しいパッケージを追加するとき

- バージョン更新用の PR をマージする前に、新しい名前を npm に登録します。
- 初回に手動公開する場合はリポジトリのルートで `npm run check` を実行し、
  認証済みの環境から対象を明示して `npm publish --workspace=<パッケージ名>` を実行します。
- npm のパッケージ設定で `37108/tsumugu` の `release.yml` を Trusted Publisher に登録し、
  直接公開する権限を有効にします。[npm の設定手順](https://docs.npmjs.com/trusted-publishers/)に従って初回の公開を確認します。

Changesets はパッケージごとに公開します。新しいパッケージだけが未登録だと、
そのパッケージに依存する CLI をインストールできないことがあります。`0.4.0` では MDX レンダラーが未公開のまま CLI が公開されました。
公開時の 404 は認証や Trusted Publisher の設定が原因でも発生します。

`0.7.0` では手動で公開したパッケージの依存に `workspace:*` が残り、npm でインストールできませんでした。
現在は内部依存に実際のバージョンを記載し、テストで参照先のバージョンと照合します。

## 公開前の検査

`npm run release` は `vp run check` が成功した場合だけ `changeset publish` を実行します。
`tests/packaging.test.ts` は各パッケージの `npm pack` の結果を検査します。

- JavaScript と型定義が含まれていること
- ソース、テスト、ビルドの中間ファイルが含まれていないこと
- `exports` と `bin` が指すファイルがすべて存在すること

## 依存関係と配布元

`npm run sbom` は `@cyclonedx/cyclonedx-npm` で本番の依存関係を CycloneDX 1.7 形式の
`sbom.cyclonedx.json` に出力します。npm 標準の SBOM は開発用と本番用の両方で使う
`esbuild` などが `--omit=dev` で除外されたため、このツールを使っています。
`tests/licenses.test.ts` が同じ出力を使ってライセンスを確認します。

公開後の署名と provenance は `npm audit signatures` で検証できます。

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
