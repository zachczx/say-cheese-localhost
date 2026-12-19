# Lingo profile

This profile covers the Lingo pages that the case study on zixianchen.com shows, at the size the
site uses: a `1500 × 844` window saved as `3000 × 1688` images. Say Cheese Localhost does not
start Lingo.

## Start Lingo

In `A:\lingo`, start the API and the web app with the database setting blank. Lingo's `.env`
sets `DATABASE_URL`, and a search made against a real database is recorded as a real search.
A blank value makes the API run from the glossary built into it.

```powershell
$env:DATABASE_URL = ' '; just dev
```

On Linux or in Git Bash:

```shell
DATABASE_URL=' ' just dev
```

The web app is at `http://127.0.0.1:5188` and calls the API on port 8081. Lingo loads analytics only when
`APP_ENV` is `production`, so keep it at `development`.

## Capture

Select **Lingo** in Say Cheese. Shots frame themselves in both modes, so batch mode can capture
them unattended. Two need a hand:

- `quiz-starter-round` opens a Starter practice round on its first question. To show an answer
  marked, keep **Prepare each shot manually** on and choose one. Lingo keeps a round in progress
  in the browser, so a second capture reopens the same round.
- `saved` is empty until terms are saved in the Chrome profile that Say Cheese runs in.

Lingo follows the system's dark setting. Set **Color scheme** to light for the case study.

## Shot list

Shots marked _case study_ start selected and follow the case study's chapter order. Shots marked
_new_ also start selected and have a name for the site, but the case study does not show them
yet. The rest start cleared.

1. `home` — `/` — case study
2. `terms-directory` — `/terms/browse/C` — case study
3. `terms-search-dc` — `/terms?q=DC&warning=disable` — case study
4. `newbie-overview` — `/newbie` — case study
5. `newbie-starter-terms` — `/newbie`, scrolled to the ten starter terms — case study
6. `newbie-attending-a-meeting` — `/newbie?category=attending-a-meeting`, scrolled to its terms — case study
7. `confusables-overview` — `/confusables` — case study
8. `confusables-different-meanings` — `/confusables?category=different_meanings` — case study
9. `confusables-usage-and-grammar` — `/confusables?category=usage` — case study
10. `confusables-word-forms` — `/confusables?category=different_forms` — case study
11. `explore-change-trails` — `/explore`, scrolled to Change trails — case study
12. `explore-built-from-within-and-lookalikes` — `/explore`, scrolled to Built from within — case study
13. `explore-most-domains-and-longest` — `/explore`, scrolled to Most domains — case study
14. `quiz-overview` — `/quiz` — case study
15. `quiz-starter-round` — `/quiz?mode=starter` — case study
16. `term-mom` — `/terms/mom` — new
17. `agency-govtech` — `/agencies/government-technology-agency` — new
18. `methodology-evidence` — `/methodology`, scrolled to the evidence labels — new
19. `agencies` — `/agencies`
20. `labs` — `/labs`
21. `saved` — `/saved`

Files use the project-prefixed sequence `lingo-01-home.webp` through `lingo-21-saved.webp`. To
update the case study, use **Copy to project…** and choose `src/lib/screenshots/lingo` in the
site's repository. It copies each image under the site's name, for example `home.webp`. Shots
19–21 are not on the site, so they are not offered.

A direct link to `/terms?q=DC` is not counted as a search, so `terms-search-dc` records nothing
even when a database is connected.

`warning=disable` hides Lingo's notice that search is running in fallback mode. It only works on
Lingo's development server.

`tests/lingo-portfolio-shots.test.ts` fails if the manifest drifts from this list.

`manifest.json` in this folder is the hand-editable source of truth. Each build also copies it
to `dist/profiles/lingo/manifest.json` as standalone JSON.
