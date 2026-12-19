# Profile reference

A profile is a JSON manifest at `src/profiles/<folder>/manifest.json`. The build bundles every
manifest and validates it against `src/profiles/schema.ts`. Validation errors stop the build
and name the manifest. `src/profiles/demo/manifest.json` is a small working example.

## Profile fields

| Field                 | Required | Description                                                                                                                                                                                   |
| --------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                  | Yes      | Unique identifier. Saved settings are keyed by it, so avoid renaming it.                                                                                                                      |
| `label`               | Yes      | Name shown in the project list.                                                                                                                                                               |
| `order`               | No       | Integer position in the project list. Lower comes first; profiles without one sort last.                                                                                                      |
| `defaultBaseUrl`      | Yes      | HTTP or HTTPS URL. The controller only accepts localhost and loopback addresses.                                                                                                              |
| `baseUrlHint`         | No       | 1–160 characters of help shown under the Base URL field.                                                                                                                                      |
| `outputDirectory`     | Yes      | Folder beneath Chrome's Downloads directory, for example `say-cheese-localhost/demo`.                                                                                                         |
| `timezone`            | No       | IANA time zone the capture window reports, for example `Europe/London`. Defaults to `Asia/Singapore`. Chrome builds that refuse the override to extensions keep the system time zone instead. |
| `defaultViewport`     | Yes      | Viewport preset ID from `src/profiles/viewports.ts`, for example `phone`.                                                                                                                     |
| `timeouts`            | No       | Per-stage deadlines. See [Timeouts](#timeouts).                                                                                                                                               |
| `preflight`           | No       | A same-origin JSON endpoint that must match `expected` values before any capture starts.                                                                                                      |
| `requestReplacements` | No       | Image URL patterns to fulfill from bundled assets under `public/profiles/<profile>/assets/`.                                                                                                  |
| `shots`               | Yes      | Ordered list of shots. See [Shot fields](#shot-fields).                                                                                                                                       |

## Shot fields

| Field              | Required | Description                                                                                                                                     |
| ------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | Yes      | Unique within the profile, compared case-insensitively.                                                                                         |
| `label`            | Yes      | Name shown in the shot queue.                                                                                                                   |
| `path`             | Yes      | Same-origin absolute path, for example `/app/tasks?view=week`.                                                                                  |
| `filename`         | Yes      | Output file name ending in `.webp`, unique within the profile. No folders.                                                                      |
| `projectFilename`  | No       | Name the image has in your project, ending in `.webp` and unique within the profile. Shots with one can be copied with **Copy to project**.     |
| `enabledByDefault` | Yes      | Whether the shot starts selected.                                                                                                               |
| `preparation`      | No       | Hint shown while the user prepares the shot manually.                                                                                           |
| `ready`            | No       | Conditions to wait for before the actions: `selector` or `url` (with `*` wildcards).                                                            |
| `actions`          | No       | Ordered steps that frame the shot: `wait-for-selector`, `click`, `select-index`, `scroll-to`, `wait-for-url`, `delay`. See [Actions](#actions). |
| `capture`          | No       | `mode` of `viewport`, `full-page`, or `element` (with `selector`), `captureBeyondViewport`, and `crop`. See [Crop](#crop).                      |
| `settleMs`         | No       | Batch mode only. Extra delay before capturing.                                                                                                  |

Profiles cannot run arbitrary JavaScript. Actions are limited to the declarative list above.

## Actions

Actions run before every capture, in both modes. With **Prepare each shot manually** on, the
shot opens already framed, so you only adjust it when something looks wrong. If a step fails
there, the controller says which one and leaves the page for you to frame by hand. In batch
mode a failed step fails the shot.

`wait-for-selector`, `click` and `scroll-to` find their element with `selector`, `text` or both:

- `selector` alone uses the first element the CSS selector matches.
- `text` matches an element whose visible text is exactly this, with runs of whitespace treated
  as one space. When a heading and the text inside it both match, the innermost element is
  used. Text that matches more than one separate element is an error rather than a guess, so
  add a `selector` to narrow the search.
- A `click` found by `text` clicks the link, button or label that holds the text.
- A `click` with `"optional": true` is skipped when nothing matches, for example a question the
  app asks only once. It checks immediately, so put a `wait-for-selector` before it for something
  that is on the page either way. Text that matches several elements is still an error.

`scroll-to` brings the element to the top of the viewport, 12px below any fixed or sticky
header, which it measures after scrolling. Set `topOffset` to use a fixed distance instead. If
the page is too short to bring the element to the top, the capture goes ahead with a warning.

```json
"actions": [
  { "type": "wait-for-selector", "text": "Ready to use" },
  { "type": "scroll-to", "text": "Ready to use" }
]
```

## Crop

`crop` inside `capture` trims the image from any of `top`, `right`, `bottom` and `left`. Each value
is a number of pixels or a percentage of the captured width or height, and edges left out are not
trimmed. This removes a 240px sidebar and the bottom tenth:

```json
"capture": { "mode": "viewport", "crop": { "left": 240, "bottom": "10%" } }
```

- Pixels are viewport preset pixels, before the device scale factor: `240` trims 480 image pixels
  at 2×. Browser zoom does not change them. Trims are rounded to whole pixels.
- Cropping works with every `mode`. Percentages are of the element or full document in those modes.
- The shot's `crop` replaces the one set under **Crop** in the controller; the two are not combined.
  `"crop": {}` always keeps the whole image.
- **Capture full page** in the controller also overrides `element` shots, and their crop then applies
  to the whole document.
- A crop that leaves nothing fails the shot.

## Timeouts

Each value is in milliseconds, from 1,000 to 600,000. The stage deadlines cannot exceed
`shotMs`. Human preparation in manual mode never times out. These are the defaults:

```json
"timeouts": { "shotMs": 45000, "navigationMs": 15000, "networkQuietMs": 15000, "assetsMs": 15000 }
```

- `shotMs` bounds opening, preparing, capturing, and downloading one shot.
- `navigationMs` bounds navigation until the page's load event.
- `networkQuietMs` bounds waiting for local document, script, and API requests to settle.
- `assetsMs` bounds fonts and visible images loading and decoding.
