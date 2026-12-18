# Cubby profile

This profile covers Cubby's main screens. The 25 that the case study uses start
selected, and the rest start cleared. Use it only against
Cubby's synthetic, manually verified QA environment. Say Cheese Localhost does not start the app
or seed its database.

## Prepare the QA environment

In `A:\cubby`, configure a disposable **screenshot QA database** in `.env.test.local`. Keep it
separate from the integration test database, because integration tests reset their database.
Then start the app:

```powershell
just dev
```

Use `just dev maps` for the Beep and Bus Driver shots. It also reads OneMap and LTA, so the games
run on Singapore's real streets and bus routes. Plain `just dev` keeps both off, and those shots
then stop at the wait for the real map.

`just dev` wipes and reseeds that database on every start, so seeded dates stay relative to
today. Use `just dev keep`, or `just dev keep maps`, to start without wiping it. `just verify-test-db` checks the seed and
is read-only.

## Capture

Select **Cubby** in Say Cheese. Its default base URL is `http://127.0.0.1:5173`, and a
customized URL is kept per profile. Confirm the synthetic household in the app before
capturing. Localhost alone does not prove an application uses safe data, and this profile does
not run an automated QA preflight.

Shots frame themselves in both modes: `dashboard-recent` scrolls to Home's Quick log,
`gym-workout` opens the latest workout, and `illness` opens the seeded Common cold episode. The
case study shots need no other preparation, so batch mode can capture them unattended.
`gym-exercise` still needs an exercise opened by hand.

The game shots answer **One phone**, choose the real map and set Play's weather to **Sunny**,
because Cubby darkens its maps after 7 PM. `beep-driver-trip` accepts the first ride and captures
the drive to the pickup, and `bus-driver-cab` drives bus 7 from Orchard. Rides are random, so
capture the trip again for another road. LTA's route list can take a minute to load after the API
starts. A running game asks before its page closes, and Say Cheese accepts that prompt when it
opens the next shot or closes the window. Cubby lets one bus drive at a time and can hold the last
one for 2 minutes, so wait before capturing it again.

Screen Timer is captured stopped on purpose. A started timer is shared with the household, so
its countdown bar would cover every later shot until it ended.

Review files in Downloads before publishing them, particularly when using a private QA photo
directory. Do not point this profile at production-backed development.

## Desktop

Select **Cubby desktop** for `3840 × 2160` images of Home, Limits, Schedule, Growing Up, Feed and Play. They
save to `Downloads/say-cheese-localhost/cubby-desktop/`. `dashboard-recent` is not included, because
Quick log is only on mobile Home. Its manifest is `src/profiles/cubby-desktop/manifest.json`.

## Shot list

Shots marked _case study_ start selected and follow the case study's chapter order. The
others start cleared.

1. `dashboard` — `/app` — case study
2. `dashboard-recent` — `/app`, scrolled to Quick log — case study
3. `tasks` — `/app/tasks` — case study
4. `limits` — `/app/limits` — case study
5. `screentimer` — `/app/screentimer` — case study
6. `enrichment` — `/app/enrichment` — case study
7. `schedule` — `/app/schedule` — case study
8. `gym-workout` — `/app/workouts`, then the latest workout — case study
9. `illness` — the seeded Common cold episode — case study
10. `sleep` — `/app/sleep` — case study
11. `coffee` — `/app/coffee` — case study
12. `meals` — `/app/meals` — case study
13. `jobs` — `/app/jobs` — case study
14. `expiry` — `/app/expiry` — case study
15. `stock` — `/app/stock` — case study
16. `market` — `/app/market` — case study
17. `finance` — `/app/finance` — case study
18. `vouchers` — `/app/finance/benefits` — case study
19. `growing-up` — `/app/growing-up` — case study
20. `feed` — `/app/journal/moments` — case study
21. `play` — `/app/play` — case study
22. `beep` — `/app/play/rides`, with a ride to Singapore Zoo ready to book — case study
23. `beep-driver` — `/app/play/driver`, offline on the real map
24. `bus-driver` — `/app/play/bus-driver`, with bus 7 picked
25. `gym-exercise` — `/app/workouts/stats/exercises`, then open an exercise
26. `timeline` — `/app/timeline` — case study
27. `calendar` — `/app/calendar`
28. `household` — `/app/household`
29. `track` — `/app/track`
30. `apps` — `/app/all`
31. `beep-driver-trip` — `/app/play/driver`, driving to a pickup — case study
32. `bus-driver-cab` — `/app/play/bus-driver`, driving bus 7 from Orchard — case study

Files use the project-prefixed sequence `cubby-01-dashboard.webp` through `cubby-32-bus-driver-cab.webp`,
so their order and source stay clear outside the output folder. To update the
case study, use **Copy to project…** and choose `src/lib/screenshots/cubby` in the site's
repository. It copies each image under the site's name, for example `dashboard.webp`, or
`dashboard-desktop.webp` from **Cubby desktop**. Shot 25 and shots 27–30 are not on the
site, so they are not offered.
`dashboard-recent` keeps its ID and file name because the case study uses them, although Cubby
replaced Recent with Quick log. The `gym-*` IDs and file names predate Cubby's rename to
Workouts. They are kept so saved selections still line up. Travel left Cubby in October 2026, so it has no shot. Recap has none
either, because the Feed takes its place in the case study. The Feed keeps its older
`/app/journal/moments` route.

The seeded vouchers are real Singapore ones with real dates. Capture `vouchers` before
31 December 2026, while two of them still show as expiring soon.

`tests/cubby-portfolio-shots.test.ts` fails if the manifest drifts from this list.

The Home evolution archives at `/app/labs/home-evolution/*` are not included. The case study
shows them at desktop size, and they no longer change.

`manifest.json` in this folder is the hand-editable source of truth. Each build also copies it
to `dist/profiles/cubby/manifest.json` as standalone JSON.
