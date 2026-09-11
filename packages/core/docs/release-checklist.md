# Release checklist — `@honeycomb/charts`

Use before tagging or **`npm publish`**. Tick items with the reviewing maintainer.

## Scope

- Package: **`@honeycomb/charts`** in repo path **`honeycomb/packages/core/`**.
- User-facing delta must match **`CHANGELOG.md`** for the version you are shipping.

## Automation (must be green)

- [ ] From **`honeycomb/packages/core`**: `npm ci` → **`npm run verify:all`** (or at minimum **`npm run build`** && **`npm test`** && **`npm run lint`**).
- [ ] **`npm run publish:dry`** (or **`npm pack --dry-run`**) succeeds; tarball contains **`dist/`**, **`README.md`**, **`CHANGELOG.md`**, and listed **`docs/`** per `package.json` **`files`**.

## Changelog & version

- [ ] **`CHANGELOG.md`**: `[Unreleased]` is empty or only holds post-release notes; the version header you publish matches **`package.json`** **`version`**.
- [ ] **`package-lock.json`** version matches **`package.json`** (regenerate with **`npm install --package-lock-only`** if you bumped version by hand).

## Docs & examples (spot-check)

- [ ] **`README.md`**: install line uses **`@honeycomb/charts`** and documents **`lightweight-charts`** peer **`>=5.0.0`**.
- [ ] Any example README that pins a version (e.g. **`examples/replay/README.md`**) matches **`package.json`**.

## Sign-off

| Role     | Name | Date |
| -------- | ---- | ---- |
| Author   |      |      |
| Reviewer |      |      |

When all boxes are checked, link this file or the filled PR section in the merge or tag notes.
