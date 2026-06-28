# OSS / Obsidian-Submission Readiness

A checklist for publishing Pinboard to the official Obsidian Community Plugins
directory. Grouped by priority: **blockers** must be done before submitting,
**required artifacts** are part of the release mechanics, then code review,
polish, and the submission steps themselves.

Reference: <https://docs.obsidian.md/Plugins/Releasing/Submission+requirements+for+plugins>

---

## 1. Blockers (submission will be rejected without these)

- [ ] **Rename the plugin `id`.** Obsidian's guidelines forbid the words
      `obsidian` or `plugin` in the manifest `id`. Current id is
      `obsidian-pinboard` → change to `pinboard` (check it's free in
      [community-plugins.json](https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json)).
      This must match the eventual folder name in `.obsidian/plugins/<id>/`.
      - Update `manifest.json` `id`
      - The `package.json` `name` and the git repo name may stay as-is, but
        keeping them consistent (`pinboard`) avoids confusion.
- [ ] **Add a `versions.json`.** Required: maps each plugin version to the
      minimum Obsidian app version. Minimal valid file:
      ```json
      { "0.1.0": "1.4.0" }
      ```
- [ ] **Add a screenshot/GIF to the README.** (User-noted, and reviewers
      expect a visual.) A short animated GIF of drawing a link → pressing `r` →
      cards snapping together tells the whole story. Record with the
      `asciinema` skill or a screen recorder; drop it near the top of the
      README under the intro paragraph. Commit the asset (e.g. `docs/demo.gif`)
      so it renders on GitHub *and* in the plugin directory listing.
- [ ] **Verify `minAppVersion` is honest.** `1.4.0` is declared — confirm every
      Obsidian API used (`createClassComponent` from `svelte/legacy` is ours,
      but `MarkdownRenderer.render`, `ItemView`, `getLeaf("split")`, etc.) all
      exist at 1.4.0. If unsure, bump to a recent stable (e.g. `1.5.0`+) — it's
      safer to over-declare than to crash on old installs.

## 2. Required release artifacts & process

- [ ] **GitHub release per version.** Obsidian installs from GitHub Releases,
      not from the repo tree. Each release needs:
      - Tag = the exact version string, **no `v` prefix** (e.g. `0.1.0`).
      - `main.js`, `manifest.json`, **and** `styles.css` attached as individual
        binary assets (not just inside the source zip).
- [ ] **`main.js` is gitignored** (correct — it's a build artifact). Because of
      this, a release workflow is strongly recommended so the build is never
      stale or hand-uploaded.
- [ ] **Add a release GitHub Action.** Create `.github/workflows/release.yml`
      that, on a pushed tag, runs `pnpm install && pnpm run build` and uploads
      `main.js`, `manifest.json`, `styles.css` to the release. (Obsidian's
      sample-plugin ships one you can adapt.)
- [ ] **Add a CI workflow.** `pnpm run test` + a build on PRs/pushes. Signals
      the project is maintained and catches regressions. There are already
      property-based tests (`*.test.ts`) — wire them into CI.

## 3. Code / guideline review

Mostly clean. Audit found **no** `console.log`, **no** `innerHTML`, **no**
`any` types, and CSS that uses `var(--…)` theme variables with sensible
fallbacks. Remaining items:

- [ ] **`vault.adapter` usage in `pinboard-store.ts`** (read/write/exists/remove
      on the `.pinboard.json` sidecar). Reviewers sometimes flag direct
      `adapter` access in favour of the `Vault` API. The Vault API only handles
      `TFile`s it knows about; a non-markdown sidecar is a legitimate reason to
      use `adapter`, but be ready to justify it in the PR, or switch to
      `Vault.create`/`Vault.process` where a `TFile` exists. Low risk, but
      pre-empt the reviewer question.
- [ ] **Command naming.** The command `id: "open-pinboard"` /
      name `"Open Pinboard view for current file"` — Obsidian auto-prefixes the
      plugin name, so the visible command becomes "Pinboard: Open Pinboard view
      for current file" (redundant). Trim to `"Open for current file"` or
      `"Open current file"`.
- [ ] **`isDesktopOnly: false`** is declared — confirm it genuinely works on
      mobile (touch link-dragging, window-level keydown listeners). If untested
      on mobile, either test it or set `isDesktopOnly: true` honestly. The
      keyboard-centric UX (`r`, `f`, arrow keys) suggests desktop-first.
- [ ] **`onunload` doesn't detach leaves** — intentional for hot-reload, but
      Obsidian guidelines generally want clean teardown. Verify registered
      events/DOM listeners are all cleaned up (the `registerEvent` calls are
      auto-unregistered; the `window.addEventListener("keydown")` in
      `PinboardApp.svelte` is removed in an effect cleanup — good). Leaving
      leaves attached is acceptable; just be aware reviewers may ask.
- [ ] **Optional manifest fields.** Consider adding `authorUrl` (your site /
      GitHub) and, if wanted, `fundingUrl`. Not required.

## 4. README / docs polish

- [ ] **Drop or rewrite the "Status: First pass" section.** "First pass" reads
      as unfinished to a prospective user. Reframe as a short "Roadmap" with the
      future-work bullets, or remove it.
- [ ] **Lead with the screenshot/GIF** (see blockers).
- [ ] **Scenes references.** The README leans on the sibling "Scenes" plugin
      for context. Fine if Scenes is (or will be) public; otherwise a reader
      can't follow the comparison. Consider a one-line "compatible document
      format" note instead of assuming familiarity.
- [ ] **Installation section.** Add a "from Community Plugins" install blurb
      (once accepted) above the dev instructions, so end users aren't dropped
      straight into `pnpm install`.

## 5. Submission steps (once the above is done)

1. [ ] Cut the `0.1.0` GitHub release with the three attached assets.
2. [ ] Fork [`obsidianmd/obsidian-releases`](https://github.com/obsidianmd/obsidian-releases).
3. [ ] Add an entry to `community-plugins.json` (id, name, author, description,
       repo `krisajenkins/obsidian-pinboard`).
4. [ ] Open the PR. An automated bot validates the manifest, release assets, and
       naming rules — fix whatever it flags.
5. [ ] A human reviewer follows up (often with code-style nits). Expect the
       `id` and `vault.adapter` points above to come up; the rest of the code
       is in good shape.

---

## Quick-status summary

| Area | State |
| --- | --- |
| Code quality (no `console`/`innerHTML`/`any`, theme-aware CSS) | ✅ Good |
| Tests (property-based, present) | ✅ Good, but not in CI |
| `manifest.json` | ⚠️ `id` must lose the `obsidian-` prefix |
| `versions.json` | ❌ Missing (required) |
| GitHub release + assets | ❌ Not set up |
| Release/CI workflows | ❌ Missing |
| README screenshot | ❌ Missing |
| `vault.adapter` justification | ⚠️ Be ready to defend |
| Mobile support claim | ⚠️ Verify or set desktop-only |
