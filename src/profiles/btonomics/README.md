# BTOnomics profile

This profile covers btonomics.com at desktop size only: a `1920 × 1080` window saved as
`3840 × 2160` images, the size the case study on zixianchen.com uses. Say Cheese Localhost does
not start BTOnomics.

## Start BTOnomics

In `A:\btonomics`, build the site and serve the build:

```powershell
pnpm build && pnpm preview --port 4322
```

Do not capture `pnpm dev`. Astro's dev toolbar appears at the bottom of its pages, and search has
no index there. The profile uses port 4322 because the dev server uses 4321.

Astro runs one preview server per project. If it says another is running, either set **Base URL**
to the address it prints, or stop that one with `pnpm astro preview stop`. The preview serves
`localhost` only, so `127.0.0.1` does not connect.

## Capture

Select **BTOnomics** in Say Cheese. Every shot except `search` frames itself in both modes, so
batch mode can capture them unattended. `search` starts cleared because the page cannot be opened
with a search in its address: keep **Prepare each shot manually** on and type one.

The ceiling fan on the main pages is a looping video, so its blades differ between captures.

## Shot list

Shots marked _case study_ replace an image the case study shows today. The rest have a name for
the site, but the case study does not show them yet.

1. `home` — `/` — case study, as `main.webp`
2. `home-guides` — `/`, scrolled to the renovation steps
3. `home-verdicts` — `/`, scrolled to the verdicts
4. `home-latest` — `/`, scrolled to the latest posts
5. `home-categories` — `/`, at the end of the page
6. `guides` — `/guides`
7. `guides-all` — `/guides`, scrolled to Every guide
8. `verdicts` — `/verdicts`
9. `verdicts-cards` — `/verdicts`, scrolled to the filters and cards
10. `review` — `/renovation/getting-nippon-paint-repaint-moldy-home`
11. `review-verdict` — the same review, scrolled to its verdict panel
12. `guide-post` — `/renovation/multi-tone-painting-works-for-greater-contrast`
13. `all-posts` — `/blog` — case study, as `topics.webp`
14. `category` — `/renovation`
15. `tag` — `/tag/Taobao`
16. `about` — `/about-us`
17. `search` — `/search`

Files use the project-prefixed sequence `btonomics-01-home.webp` through
`btonomics-17-search.webp`. To update the case study, use **Copy to project…** and choose
`src/lib/screenshots/btonomics` in the site's repository.

`tests/btonomics-portfolio-shots.test.ts` fails if the manifest drifts from this list.

`manifest.json` in this folder is the hand-editable source of truth. Each build also copies it
to `dist/profiles/btonomics/manifest.json` as standalone JSON.
