# Say Cheese Localhost

Say Cheese Localhost is a locally installed Chrome Manifest V3 extension for capturing curated localhost routes at deterministic viewport sizes. Profiles remain declarative data; the extension uses Chrome DevTools Protocol directly for navigation, preparation, and capture.

The controller is a client-only Svelte application built directly with Vite. The background
worker, capture engine, profiles, storage, and fixture remain framework-independent TypeScript
or HTML; the extension does not use SvelteKit or client-side routing.

Five profiles ship today: the local fixture demo, Cubby, Cubby desktop, Lingo, and BTOnomics. The
capture tool never starts an application or seeds its database. Setup and shot lists live beside
the manifests, for [Cubby](src/profiles/cubby/README.md), [Lingo](src/profiles/lingo/README.md)
and [BTOnomics](src/profiles/btonomics/README.md).

## Requirements

- Chrome 116 or newer
- Node.js 22 or newer
- pnpm 11.19.0

## Install and build

```powershell
pnpm install
pnpm build
```

The unpacked extension is written to `dist`.

## Load the extension

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose this repository's `dist` directory.
5. Select the Say Cheese Localhost toolbar action to open the persistent controller.

The extension requests the `debugger`, `downloads`, and `storage` permissions. Its host access
is limited to localhost and loopback origins, which the Base URL connection check uses. It
deliberately does not request broad host or tab-reading access.

## Prove the local fixture

Build once, then serve the generated fixture:

```powershell
pnpm preview
```

The default Local demo profile points to `http://localhost:5173`. In the controller:

1. Keep the Phone viewport selected.
2. Select one or both fixture shots.
3. Choose **Open**, prepare the capture window, then choose **Capture current view**.
4. The next shot opens as soon as the image is saved. Choose **Skip shot** instead to move on
   without saving. To retake a shot, run it again; the new image overwrites the old one.
5. Review the files under `Downloads/say-cheese-localhost/demo/`.

The default iPhone 14 Pro Max output is exactly `1290 × 2796` from a `430 × 932` CSS viewport
at 3× DPR, and native zoom does not change it. The end-to-end suite verifies both.

Images are WebP at quality 100 by default, which is still lossy. Inspect them before adopting
WebP for an application. If artifacts are visible, set **Image format** to PNG. PNG is lossless
and larger, and files keep their profile names with a `.png` extension.

## Development

```powershell
pnpm dev
```

This rebuilds the unpacked extension when files change. Reload the extension from `chrome://extensions` after a rebuild.

The build stamps the extension version from `package.json` into `dist/manifest.json`. Bump the version there only.

Run the complete local validation suite with:

```powershell
pnpm run ci
```

Unit tests mock Chrome DevTools Protocol. The end-to-end suite loads the built extension into
Playwright's Chromium, serves the fixture, and checks real output dimensions for batch, zoomed,
full-page, and manual captures:

```powershell
pnpm exec playwright install chromium
pnpm e2e
```

Branded Chrome 137 and newer ignores `--load-extension`, so the suite uses Playwright's Chromium.

## Add a profile

Profiles are JSON manifests. The build bundles every `src/profiles/<folder>/manifest.json`,
so adding a project means adding a folder and rebuilding:

1. Copy `src/profiles/demo/manifest.json` to `src/profiles/<folder>/manifest.json`.
2. Set a unique `id`, a `label`, the `defaultBaseUrl`, an `outputDirectory` beneath
   `say-cheese-localhost/`, and the ordered `shots`.
3. Optionally set `order` to position it in the project list. Lower numbers come first,
   and profiles without one sort last by label.
4. Run `pnpm build` and reload the extension.

To try a profile without rebuilding, choose **Import profile…** under Project and pick its
`manifest.json`. Imported profiles pass the same validation, are kept in extension storage, and
are marked "(imported)". They cannot use `requestReplacements`, because replacement images must
be bundled, and their IDs cannot match a built-in profile. Importing a file with the same `id`
again updates it. **Remove imported profile** deletes the stored copy and its saved base URL and
shot selection; images already saved stay in Downloads. When the controller opens, it removes
stored profiles that no longer pass validation or whose ID a built-in profile now uses, and says
how many.

The build fails with the manifest path and every problem if a profile is invalid or reuses
another profile's `id`. Each build also copies the manifests to `dist/profiles/<folder>/`.
[`docs/profiles.md`](docs/profiles.md) documents every field, including timeouts, readiness
conditions, and framing actions. A profile may keep its own `README.md` beside its manifest.

## Profile safety

- Base URLs are restricted to `localhost`, `*.localhost`, `127.0.0.1`, and `[::1]`.
- Shot and preflight paths must remain on the selected base origin.
- Output paths must remain beneath Chrome's Downloads directory.
- Profiles cannot execute arbitrary JavaScript.
- Matching private-image requests are paused before the network layer and must be fulfilled from bundled assets or explicitly failed.
- Service workers are bypassed during capture.
- A profile with a preflight rule cannot capture unless the returned JSON matches every required marker.

Bundled replacement assets belong under `public/profiles/<profile>/assets/`; Vite copies that tree into the extension package.

## Capture lifecycle

Every job creates a dedicated Chrome window, applies viewport, native tab zoom, and timezone emulation, and processes shots in order. The timezone comes from the profile and defaults to Asia/Singapore. **Color scheme** can force light or dark `prefers-color-scheme`, so a light and dark pair can be captured as two runs. Native zoom accepts exact values such as 220% even when the browser's zoom menu skips them. **Prepare each shot manually** is on by default. Before showing the capture controls, the job lets each page settle: local requests go quiet for half a second, up to five seconds, and Chrome paints a frame. It then runs the shot's actions, so a profile can open the shot already scrolled to a section or with a record open. Adjust the view in the capture window if needed, then return to the controller and choose **Capture current view**. If an action fails, the controller says so and leaves the framing to you. When you capture a shot after scrolling it to a different heading, its row in the shot queue offers **Remember framing at “…”**. A remembered shot opens scrolled to that heading on every later run, after the profile's own actions, and shows **Opens at “…”** with a **Reset** button. Framings are kept per profile and shot in extension storage, alongside your base URL and selection. The heading is found by its text, so if the app renames it, the shot reports that it couldn't be framed and you frame it once more. Retakes preserve that view. Human preparation has no deadline; navigation and capture operations have bounded deadlines. Stop or closing the target ends the session and cleans up the debugger.

Profiles can tune those deadlines with an optional `timeouts` object. See
[`docs/profiles.md`](docs/profiles.md#timeouts) for the fields and defaults.

Each saved image appears as a thumbnail in the shot queue and, during manual preparation, beside
the capture actions. Select a thumbnail to review the image at full resolution with its file name
and pixel dimensions. Previews last until the controller closes or the project changes.
Each row also shows when its image was last saved. That time persists across sessions, and its
tooltip names the viewport used.

The capture window opens beside the controller when the screen has room. While preparing a
shot, press the capture shortcut in the capture window to capture without switching back. Chrome
suggests **Alt+Shift+C** but leaves it unassigned if it conflicts. Set or change it at
`chrome://extensions/shortcuts`. The preparation panel shows the active shortcut when one is set.

Turn off manual preparation to capture every shot without stopping. Actions frame each shot the same way, and a failed action fails that shot. Manual capture checks images in the capture area without moving the page. Failed images block saving; page exceptions and failed local API requests appear as warnings for human review. A saved image still needs visual inspection.

Enable **Capture full page** to sweep lazy content, restore the prepared scroll position, and capture the complete document as one continuous WebP. Full-page output keeps the selected viewport width and has a variable height based on the rendered document.

Under **Advanced**, **Render beyond the viewport** lays the page out at its full height while
capturing the current view. Try it if content is clipped. Fixed top and bottom bars may move.

Under **Crop**, trim any edge of every image by pixels (`120`) or a percentage (`10%`), for example
to remove a sidebar. A shot can set its own `crop` in its profile, which is used instead. See
[`docs/profiles.md`](docs/profiles.md#crop).

Under **Viewport**, **Also capture at** adds more viewports to the run. Each shot is then
captured once per viewport, and each viewport saves into its own folder named by its preset,
for example `Downloads/say-cheese-localhost/cubby/desktop/`. With only one viewport selected,
files stay directly in the output folder. **Desktop, 4K image** saves `3840 × 2160` files from a
`1920 × 1080` page.

Files with the same name are overwritten by default, so a profile's output folder always holds
the latest images. Enable **Save each run in its own folder** to keep earlier runs. Each run
then writes beneath a local date and time folder, for example
`Downloads/say-cheese-localhost/demo/2026-10-13_014502/`.

## Copy images to your project

Images always save to Downloads first. After reviewing them, choose **Copy to project…** below the
shot queue to copy the ones you select into your project, under the name each shot's
`projectFilename` gives. The button only appears for profiles that set one.

1. Choose the folder that holds the project's images. Chrome needs you to pick it, so a profile
   cannot set it. Say Cheese remembers the folder for each profile.
2. Check the list. Each image says whether it is a new file or replaces one, and points out when
   the current file has a different size. Nothing is selected for you.
3. Select images and choose **Copy**. An image is not copied if its file in the project changed
   after the list loaded.

Chrome may ask you to allow access to the folder again. Images can be copied until the controller
closes or the project changes. With extra viewports, only the main viewport's image can be copied.
PNG images are copied with a `.png` extension, so they do not replace a `.webp` file.

## Closing the controller

Closing the controller during a run asks for confirmation first. If it closes anyway, the
background worker detaches the debugger and closes that run's capture window. The next
controller to open also cleans up any capture window left behind.

By default, a completed or stopped job closes its capture window. Users may retain the window after a failure for inspection. Debugger detachment and emulation cleanup still occur before the window is retained.
