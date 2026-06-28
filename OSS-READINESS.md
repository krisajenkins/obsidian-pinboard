# OSS / Obsidian-Submission Readiness

A checklist for publishing Pinboard to the official Obsidian Community Plugins
directory. Grouped by priority: **blockers** must be done before submitting,
**required artifacts** are part of the release mechanics, then code review,
polish, and the submission steps themselves.

Reference: <https://docs.obsidian.md/Plugins/Releasing/Submission+requirements+for+plugins>

---

## 1. Blockers (submission will be rejected without these)

- [x] **Rename the plugin `id`.** Done — `manifest.json` `id` is now `pinboard`.
      ⚠️ Still verify `pinboard` is free in
      [community-plugins.json](https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json)
      before submitting; if taken, pick another and update the manifest +
      README install path.
- [x] **Add a `versions.json`.** Done — `{ "0.1.0": "1.4.0" }`.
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
      not from the repo tree. The release workflow below now handles this — you
      just push a version tag. Each release needs (and the workflow produces):
      - Tag = the exact version string, **no `v` prefix** (e.g. `0.1.0`).
      - `main.js`, `manifest.json`, **and** `styles.css` attached as individual
        binary assets (not just inside the source zip).
- [x] **`main.js` is gitignored** (correct — it's a build artifact). The release
      workflow rebuilds it, so it's never stale or hand-uploaded.
- [x] **Add a release GitHub Action.** Done — `.github/workflows/release.yml`
      fires on a `N.N.N` tag, runs tests + build, checks the tag matches the
      manifest version, and publishes the three assets. To cut a release:
      `git tag 0.1.0 && git push origin 0.1.0`.
- [x] **Add a CI workflow.** Done — `.github/workflows/ci.yml` runs
      `pnpm run test` + build on pushes to `main` and on PRs.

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
- [x] **Command naming.** Done — command name is now `"Open for current file"`
      (shows as "Pinboard: Open for current file"), no longer redundant.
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

- [x] **Drop or rewrite the "Status: First pass" section.** Done — now a
      "Roadmap" section.
- [ ] **Lead with the screenshot/GIF** (see blockers).
- [ ] **Scenes references.** The README leans on the sibling "Scenes" plugin
      for context. Fine if Scenes is (or will be) public; otherwise a reader
      can't follow the comparison. Consider a one-line "compatible document
      format" note instead of assuming familiarity.
- [x] **Installation section.** Done — added a "Community plugins" + manual
      install blurb above the dev instructions.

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
| Tests (property-based) | ✅ Now run in CI |
| `manifest.json` `id` | ✅ Renamed to `pinboard` (verify it's free) |
| `versions.json` | ✅ Added |
| Release/CI workflows | ✅ Added |
| Command naming | ✅ Fixed |
| README install section + Roadmap | ✅ Done |
| GitHub release + assets | ⬜ Push a `0.1.0` tag to produce |
| README screenshot | ❌ Missing (needs you) |
| `vault.adapter` justification | ⚠️ Be ready to defend |
| Mobile support claim | ⚠️ Verify or set desktop-only |
