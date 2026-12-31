# Contributing to Lovat

Thanks for helping improve Lovat, Highlander Robotics' scouting platform. You do not need to build every app to contribute: choose the part of the monorepo that owns your change, learn its conventions, and verify the behavior you touched.

For help using Lovat rather than developing it, visit [Lovat Learn](https://learn.lovat.app). For technical context, start with the [developer docs](docs/README.md), [architecture](docs/architecture.md), and the nearest `AGENTS.md` files.

## 1. Find the right place to work

| Location | Responsibility | Stack |
| --- | --- | --- |
| [`apps/api`](apps/api) | Replacement API, auth, report lifecycle, and service orchestration | Bun, Elysia, TypeScript |
| [`apps/dashboard/mobile`](apps/dashboard/mobile) | Dashboard for iOS and Android | Expo, React Native, TypeScript |
| [`apps/dashboard/desktop`](apps/dashboard/desktop) | Dashboard for web and native desktop | SvelteKit, Tauri, TypeScript, Rust |
| [`apps/collection`](apps/collection) | Match and form collection, offline persistence, and report uploads | Expo, React Native, TypeScript |
| [`apps/worker`](apps/worker) | Scheduled imports, background jobs, and API effects | Bun, TypeScript |
| [`apps/website`](apps/website) | Public website and related operational routes | SvelteKit, TypeScript |
| [`apps/learn`](apps/learn) | User tutorials and documentation | Astro, Starlight, MDX |
| [`apps/server`](apps/server), [`apps/dashboard`](apps/dashboard) (Flutter root) | Retained legacy API and Dashboard implementations | Express, TypeScript; Flutter, Dart |
| [`packages/`](packages/README.md) | Shared schemas, models, game definitions, analysis, and client logic | TypeScript, Prisma |
| [`tools/pr-reviewer`](tools/pr-reviewer) | Automated PR review tooling | Node.js, TypeScript |
| [`docs/`](docs), [`scripts/`](scripts), [`.github/`](.github), [`.railway/`](.railway) | Developer docs, coordination, CI, and infrastructure | Markdown, scripts, and configuration |

### Shared code belongs in packages

- `@lovat/db` owns the canonical Prisma schema, migrations, generated types, and database client. Never import it into browser or mobile bundles.
- `@lovat/games` owns season-specific constants and wire enums; `@lovat/forms` owns portable question and validation rules.
- `@lovat/api` and `@lovat/contracts` own API schemas and compatible wire types; `@lovat/api-client` owns generated typed transport. Preserve which protocol and auth path each consumer uses.
- `@lovat/analysis` owns shared metric, scoring, and prediction logic; `@lovat/dashboard-core` owns shared Dashboard rules.

Use a package's exported interface rather than reaching into another application's source tree. Keep each app/package independently buildable, with its own lockfile. Do not introduce a root workspace, duplicate shared logic, or drive-by dependency updates.

## 2. Set up your development environment

Clone the repository and choose the base branch agreed with the maintainer:

```bash
git clone https://github.com/HighlanderRobotics/lovat.git
cd lovat
git fetch origin
```

There is no root `npm install`. Install dependencies from the app or package directory using its committed lockfile. For npm-based apps, use `nvm use` when an `.nvmrc` is present, then `npm ci`. For Bun apps, use the version from the app's manifest/README and `bun install --frozen-lockfile`. Do not replace a lockfile with one from a different package manager.

| App | Local setup and start (from its directory) |
| --- | --- |
| [API](apps/api/README.md) | Bun 1.4.4, Node 22.20.0 for shared tooling, PostgreSQL and Redis. First `npm ci` and `npm run build` in `packages/db`; then `bun install --frozen-lockfile`, `bun run build`, `bun run start` in `apps/api`. |
| [Worker](apps/worker/README.md) | Bun and supported Node for shared package builds; disposable database and permitted TBA credentials. `bun install --frozen-lockfile`, then `bun run start` only after checking the configured target. |
| [Dashboard mobile](apps/dashboard/mobile/README.md) | Node 24.6.0; `npm ci`, then `npm run ios` or `npm run android`. `npm start` launches the development client bundler. |
| [Dashboard desktop](apps/dashboard/desktop/README.md) | Node as pinned in `.nvmrc`; `npm ci`, then `npm run dev:mock` for fixtures or `npm run dev` for web. Native desktop also needs Rust and Tauri platform prerequisites; `npm run tauri:dev`. |
| [Collection](apps/collection/README.md) | Node 24.6.0, npm 11.5.1, Expo. `npm ci`, `npm run preflight -- tooling`, then `npm run ios` or `npm run android`. |
| [Website](apps/website/README.md), [Learn](apps/learn/README.md) | Use each app's documented Node version; `npm ci`, then `npm run dev`. |
| [Legacy Server](apps/server/README.md), [Flutter Dashboard](apps/dashboard/README.md) | Use the app's README for its pinned toolchain and local commands; these are not the replacement implementations. |

Native iOS builds require macOS, the documented Xcode version, and CocoaPods. Android builds require the documented Android SDK, JDK, and an emulator or test device. Review the app README before generating native projects, signing, or installing onto a physical device.

Copy a committed `.env.example` only where the app instructs you to do so. Use local fixtures or approved staging resources; ask a maintainer for test access instead of sharing credentials. Dashboard mobile uses `EXPO_PUBLIC_LOVAT_API_BASE`; Collection uses `EXPO_PUBLIC_API_URL`; Dashboard desktop uses `LOVAT_API_BASE`. Public client variables are bundled into the app and must not contain secrets.

## 3. Implement a focused change

1. Discuss substantial features or schema changes first. If the work has a Linear issue, assign/update it and link the issue to the eventual PR. For a small bug, include reproducible steps and expected behavior.
2. Read the root [AGENTS.md](AGENTS.md), app-local instructions, and [code review guidance](CODE_REVIEW.md). Search for existing implementations and shared utilities before adding a new abstraction.
3. Follow the existing directory layout and exported types. For Dashboard screens, compose reusable components separately from pages; keep typed API operations, authentication, and persistence outside render components. Use Magnolia UI and the agreed Figma references for visual work.
4. Write tests against real domain behavior and fixtures. An API or report-schema change needs affected producers and consumers updated and tested together. Preserve wire compatibility and stable report identity; do not silently reinterpret historic season data.
5. Keep changes small and focused. Explain unusual design choices in code or the PR, include migration/backfill plans when relevant, and update user/developer docs when behavior or configuration changes.

## 4. Verify before requesting review

Always run the repository structure check from the root:

```bash
./scripts/check-structure.sh
```

Then run the checks for every affected app and package. The following are local starting points (run from the specified directory after installing its dependencies); the linked CI workflows show full job setup and additional checks.

| Scope | Relevant commands |
| --- | --- |
| `apps/api` | `bun run test`, `bun run lint`, `bun run format:check`, `bun run inventory:check`; `bun run test:integration` and `bun run test:rollout` with isolated services and the required setup |
| `apps/worker` | `bun run test`, `bun run typecheck`; opt in to database tests with a migrated disposable database |
| `apps/dashboard/mobile` | `npm run check`, `npm test`, `npm run licenses:check`, `npm run test:browser-preview`, `npm run test:browser-auth`, `npm run export` |
| `apps/dashboard/desktop` | `npm run format:rewrite:check`, `npm run check`, `npm test`, `npm run test:e2e`, `npm run build`; `cargo check --locked` from `src-tauri` after preparing the web build |
| `apps/collection` | `npm run check:dependencies`, `npm run test:ci`, `npm run ts:check`, `npm run lint`, `npm run format:check`; native candidate tests for device behavior |
| `apps/website` | `npm run test:ci`, `npm run check`, `npm run lint`, `npm run format:check`, `npm run build` |
| `apps/learn` | `npm run test:ci`, `npm run lint`, `npm run format:check` |
| `packages/api` | `npm test`, `npm run generate:check`, `npm run lint`, `npm run format:check` |
| `packages/contracts`, `packages/api-client` | Contracts: `npm run compile`, `npm test`, `npm run generate:check`, `npm run spec:check`; client: `npm run generate:check`, `npm run build`, `npm test` |
| `packages/games`, `packages/forms`, `packages/analysis`, `packages/dashboard-core` | `npm test`; also `npm run lint` and `npm run format:check` for games and analysis |
| `packages/db` | `npm run build`, `npm run db:validate`, `npm run db:deploy`, `npm run db:status`, `npm run test:integration`, `npm run test:practice-migration` (disposable test DB only) |
| `tools/pr-reviewer` | `npm run typecheck`, `npm run typecheck:test`, `npm test`, `npm run build` |

The [Alpha API and Collection workflow](.github/workflows/alpha-api-collection-ci.yml) defines the full package build order, generated-contract checks, and isolated API/DB/Redis test environment. The [Dashboard mobile](.github/workflows/dashboard-mobile-ci.yml) and [desktop](.github/workflows/dashboard-desktop-ci.yml) workflows define fixture-browser and native-shell verification; install their pinned Playwright browsers before running browser suites. The [testing guide](docs/testing/README.md) covers the broader monorepo CI, including the retained legacy apps. `./scripts/check-all.sh` exercises the legacy aggregate checks; it does not build or test every rewrite package.

For report and sync changes, test offline recording, app restart, reconnect, retries without duplicate submissions, QR compatibility, and malformed/unauthorized data. For UI changes, check both light/dark mode where supported, narrow and wide layouts, empty/loading/error states, and relevant devices. A JavaScript export or successful compile is not proof of end-to-end native behavior.

## 5. Open a pull request

`main` is the default branch; `alpha` is the active rewrite branch. Confirm which branch owns the work before branching. Do not merge alpha into main, promote release branches, or push directly to a shared branch unless the maintainer explicitly approved that action.

Example for a rewrite contribution:

```bash
git status --short
git fetch origin
git switch -c your-name/short-description origin/alpha
# Make and verify your changes, then stage only the relevant files.
git add CONTRIBUTING.md
git commit -m "docs: describe contribution workflow"
git push -u origin your-name/short-description
```

For normal maintenance off the default branch, substitute `origin/main`. When a ticket applies, name the branch `<user>/<ticket-id>-<short-slug>` (e.g. `jackshim/lvt-243-api-validation`). Otherwise use `<user>/<short-description>`. Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/); add `Refs: LVT-123` in the commit footer only for the actual associated ticket.

Open a PR into the intended base branch. Follow the [PR template](.github/pull_request_template.md) and include:

- The problem, resulting behavior, and any design tradeoffs.
- Relevant screenshots or short recordings for UI changes.
- Exact verification commands and outcomes, including skipped tests and pre-existing failures.
- Contract, data, migration, environment, dependency, and deployment impact.
- A Linear issue link when applicable.

Self-review the diff, check which CI jobs actually ran, and address reviewer feedback before merge. CI selects jobs by paths; a skipped job is not a passing test. Record any accepted baseline failure separately. Keep the PR branch current through the agreed workflow, never by discarding another contributor's work.

## 6. Protect team data and deployments

- Never commit credentials, API keys, signing files, private `.env` files, personal data, production database dumps, scouting notes, or generated build/dependency folders. Use invented teams, accounts, photos, and report identifiers in test fixtures.
- Verify authentication **and** authorization. Preserve tenant, event, and source-team visibility in queries, cache keys, exports, and UI; add negative authorization tests.
- Schema changes belong in `packages/db`. Test additive, backward-compatible migrations against a disposable database before proposing release changes. Do not alter applied migration files, use resets, or run destructive database commands against an unverified target.
- Staging and production must use separate databases, caches, buckets, credentials, and deployment settings. Do not deploy, change DNS, send real emails/Slack messages, or upload releases as part of routine testing. A maintainer must authorize promotion and verify the target environment, source SHA, migration plan, and rollback path. See [deployment guidance](docs/deployment/README.md).
- Do not post secrets or exploitable security details in public issues or PRs. Report them privately to a project maintainer and coordinate remediation.
- Read the project's [AGPL-3.0 license on the default branch](https://github.com/HighlanderRobotics/lovat/blob/main/LICENSE). Submit only code and assets you have the right to contribute. Retain third-party attributions and review licenses before adding dependencies.
