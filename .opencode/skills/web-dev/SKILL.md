---
name: web-dev
description: Use when editing or adding HTML pages, CSS, vanilla JS, data/*.json, or the Python api/ handlers in the DMSdev portfolio (index.html, proyek.html, admin.html, css/style.css, js/*.js, api/upload.py). Covers the multi-page static structure, ?v= asset versioning, Indonesian copy, lite-mode performance rules, admin-managed content, and Vercel deployment.
---

# DMSdev Web Development

Static multi-page portfolio + indie game site for Dimas Abdurahman (DMSdev), deployed on Vercel. Also runs a Telegram forum bot and an admin panel through Python serverless functions.

Live: https://portofoliodms.vercel.app

## Stack and hard constraints

- **No framework, no build step, no package.json.** Plain HTML5, CSS3, vanilla ES5-style JS. Do not introduce npm, bundlers, React, Tailwind, or other dependencies. The only third-party JS is vendored in `js/vendor/` (GSAP, Lenis) and lazy-loaded.
- **Pages are separate `.html` files** sharing copy-pasted head/nav/footer markup. There are no components or includes; keep shared blocks in sync across pages when changing them.
- **Content is Indonesian.** Comments, admin labels, UI copy, and commit/devlog text are Indonesian. Keep new copy in Indonesian and match the existing informal-but-clear tone. Do not add false claims.
- **Vercel settings** (`vercel.json`): `outputDirectory: "."`, `cleanUrls: true`, `trailingSlash: false`, `/pemilik` rewrites to `/admin`. Static files are served as-is; `api/*.py` are Python serverless functions.
- **Mobile-first.** The owner develops/checks on Android. Test at phone width and keep touch behavior working.

## Directory map

- `*.html` — pages: `index`, `tentang`, `proyek`, `detail`, `galeri`, `game`, `kontak`, `devlog`, `404`, plus `admin`.
- `css/style.css` — all site styling (~1240 lines); `css/rimba.css` — Rimba/horror theme (~170 lines).
- `js/` — one concern per file, loaded with `defer`. `js/site-config.js` holds `window.SITE` (email, Telegram, changelog) and `window.DMS_TELEGRAM_BOT`.
- `js/vendor/` — GSAP and Lenis, loaded only by `js/animasi.js`.
- `data/` — JSON managed by the admin panel (see below). `docs/` — admin notes (excluded from deploy via `.vercelignore`).
- `assets/` — site media; `galeri-media/` — gallery images and panel uploads.
- `api/upload.py` — admin/content API; `api/webhook.py` — Telegram bot webhook.

## Golden rules

1. **Never edit admin-managed data by hand.** `data/galeri.json`, `data/teks.json`, `data/link.json`, `data/meta.json`, `data/proyek.json`, `data/devlog.json`, and `data/maintenance.json` are written by the panel. The source of truth for page copy/links is the HTML `data-teks`/`data-link` IDs plus the admin-managed overrides.
2. **Do not hand-edit generated project cards.** Cards inside `<!--proyek:mulai-->` … `<!--proyek:selesai-->` in `proyek.html` are regenerated from `data/proyek.json` by `api/upload.py`. Change the data/panel, not the markup.
3. **Never change the `rimba` entry in `js/data-proyek.js`.** It is explicitly protected in `docs/catatan.md`.
4. **Bump asset versions.** After editing any `css/` or `js/` file, increment the `?v=N` query string in **every** HTML that references it. Each page currently pins versions (e.g. `style.css?v=18`, `script.js?v=9`, `fitur.js?v=18`); keep them consistent.
5. **Respect lite mode.** Anything visual-heavy must no-op when `document.body.classList.contains('lite-mode')`, when `prefers-reduced-motion: reduce`, `navigator.connection.saveData`, or slow (`2g`) networks. See `js/script.js` and `js/animasi.js`.
6. **Keep existing IDs and data attributes stable.** `data-teks="<page>-<n>"`, `data-link="<page>-<n>"`, `id="..."` anchors, and form field names are consumed by the admin panel and dynamic scripts. Renaming them breaks content editing.
7. **No secrets in files.** Passwords, tokens, chat IDs come from Vercel env vars (`ADMIN_PASSWORD`, `OWNER_PASSWORD`, `GITHUB_TOKEN`, `BOT_TOKEN`, `ADMIN_CHAT_ID`, `WEBHOOK_SECRET`, `WHATSAPP_NUMBER`). The repo is public.

## Shared page skeleton

Every public page repeats this structure (copy from `index.html`):

1. `<head>`: charset, viewport, `description`, canonical/OG/Twitter tags, `theme-color #07070b`, title, favicon, `css/style.css?v=…`, `/_vercel/insights/script.js`, optional `css/rimba.css`.
2. Body chrome: `.scroll-progress`, `.cursor-glow`, `.bg-video` (lazy via `data-src`, no `src`), `.bg-overlay`, `<audio id="bgAudio">`.
3. `<nav class="liquid-nav" id="liquidNav">` with `.liquid-pill` and `.nav-item` links; mark the current page `.active`.
4. `.floating-controls` buttons: `liteToggle`, `accentToggle`, `trackSwitch`, `audioToggle` (their labels use `data-teks`).
5. `<main>` content, `<footer>` with brand, `#lightbox`, `#toast`.
6. Deferred scripts, in order: `site-config.js`, page-specific data/topic scripts, `script.js`, `fitur.js`, `/js/teks-dinamis.js` (which lazily adds `efek-ui.js` + `bahasa.js`), then optional page scripts, `/js/maintenance.js`, and `/js/animasi.js`.

When adding a page: duplicate the skeleton, give the section a unique `id`, use `data-section` on the nav item matching it, add `data-teks`/`data-link` IDs for editable text/links, include the standard scripts, and add the page to `PAGES` in `api/upload.py` if its text/links should be editable.

## CSS conventions

- Use the CSS custom properties in `:root` (`--bg #07070b`, `--glass`, `--glass-border`, `--text`, `--muted`, `--accent`, `--accent-2`). Accent colors are swapped at runtime by `js/fitur.js`, so style with `var(--accent)` rather than hard-coded indigo.
- Visual language: dark glassmorphism (`backdrop-filter` blur, subtle borders, gradients), gradient text, rounded pills, scroll-reveal `.reveal`.
- Provide a reduced path under `body.lite-mode` for expensive effects: disable `backdrop-filter`, hide `.bg-video`/`.cursor-glow`, drop heavy animations. Follow existing `body.lite-mode …` selectors.
- Rimba theme styles live in `css/rimba.css` and are scoped under the `.rimba`/`.rimba-html` classes added by `js/rimba.js`.
- Prefer plain selectors and existing utility classes (`.glass-card`, `.btn-primary`, `.btn-glass`, `.project-card`, `.hub-card`, `.tilt-card`, `.filter-btn`, `.control-pill`) over one-off inline styles. Inline `style` appears only for small exceptions.

## JS conventions

- Wrap modules in an IIFE (`(function(){ 'use strict'; … })()` or arrow IIFE). Use `var`/`const` matching the file's existing style; keep code defensive (`if (!el) return;`).
- Guard every DOM lookup. Scripts are shared across pages, so most elements are absent on any given page.
- Use `requestAnimationFrame` for scroll/pointer work and `{ passive: true }` listeners.
- Persist user prefs in `localStorage`/`sessionStorage` with try/catch: `lite`, `accent`, `lang`, `audioState`, `dms_maint`, admin session keys `adm`/`own`.
- Dynamic content loaders fetch with `{ cache: 'no-cache' }` and fail silently (`js/teks-dinamis.js`, `js/link-dinamis.js`, `js/galeri-dinamis.js`, `js/devlog-rotasi.js`).
- `js/bahasa.js` translates Indonesian → English using `data/teks-en.json` (dictionary keyed by normalized Indonesian text) and adds the 🌐 toggle. New user-facing strings should also get an entry there if English support matters.
- `js/admin.js` is the admin SPA logic; it talks to `/api/upload` with the `X-Admin-Password` header. Keep the `api()` helper and action names aligned with `api/upload.py`.

## Content data flow

- HTML carries original/fallback content with `data-teks`/`data-link` IDs. The admin panel stores overrides in `data/teks.json` and `data/link.json`; `teks-dinamis.js`/`link-dinamis.js` apply them on load.
- `data/meta.json` holds per-page SEO overrides (title/description/OG). `data/maintenance.json` toggles the maintenance overlay rendered by `js/maintenance.js`.
- `data/galeri.json` drives `galeri.html` photos; `data/proyek.json` drives project cards + detail data; `data/devlog.json` drives the devlog list/rotation.
- Admin actions go through `POST /api/upload` with `{ action, … }` and auth headers; each save creates a GitHub commit, which triggers a Vercel deploy (~1 min). Changes are not instant.

## API conventions (`api/upload.py`, `api/webhook.py`)

- Python stdlib only (`BaseHTTPRequestHandler`, `urllib`, `hmac`, `html`, `json`). Do not add pip dependencies.
- Auth: constant-time `hmac.compare_digest` against env passwords; distinguish admin vs owner permissions (delete/link/SEO/maintenance/undo are owner-only). Never log or return secrets.
- Validate and bound all input: enforce the `MAX_*` / `*_LIMIT` constants, whitelist actions/pages, escape HTML, and validate URLs (`http(s)`, `mailto:`, `tel:`; reject control chars and `//`-relative/protocol tricks) before writing.
- Preserve the atomic-commit pattern: bundle media + JSON manifest in one commit via the GitHub Contents API. Keep file paths and marker logic (`MARK_A`/`MARK_B`) intact.
- `webhook.py` must tolerate missing env vars and use HTML escaping for Telegram messages.

## SEO, performance, accessibility

- Per-page `<title>`, `meta description`, canonical, OG/Twitter tags. Detail/404 pages use `noindex`; admin uses `noindex, nofollow`.
- Images: WebP where possible, always `loading="lazy" decoding="async"` with explicit `width`/`height` on project/gallery cards to avoid layout shift. The background video is never in the initial `src`.
- `vercel.json` sets `Cache-Control` (assets long-lived, css/js `must-revalidate`) and security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`). Don't weaken these.
- Keep mobile PageSpeed high (the footer advertises 100/100/96/100). Avoid adding render-blocking resources or heavy JS.
- Use semantic landmarks, `alt` text, `aria-label`/`aria-expanded` where the existing UI does, and keyboard-friendly controls.

## Verification

There is no build, lint, or test command in this repo. Before finishing:

1. Re-check that every edited `css/`/`js/` change has a bumped `?v=` in all HTML files that load it.
2. Open the affected page(s) at mobile width; confirm nav pill, floating controls, and lite mode still work.
3. Confirm `data-teks`/`data-link` IDs and project markers were not renamed or hand-edited.
4. Sanity-check HTML nesting and that absent-on-page elements are guarded in shared scripts.
5. For `api/*.py`, verify imports remain stdlib-only, auth and input limits are preserved, and no secrets were introduced.

Report to the user which assets need version bumps and remind them that admin saves deploy automatically.
