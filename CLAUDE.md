# Chepi

A free, simple collage app for the phone, without watermarks. Web app (PWA) on GitHub Pages, no backend. Photos never leave the phone.

- `docs/spec.md`: what the app does, all decisions, the phases. Read it before you start.
- `docs/design-v2.png`: how the editor looks. `docs/design.png` and `docs/design.html`: how everything else looks. If a picture and the spec differ, the spec counts. Match colours, sizes and spacing exactly. Look at the picture first. Read only the parts of the HTML you need.
- `docs/sample/`: sample pictures for tests and screenshots. They are not part of the app.

## Who decides

The owner decides, you build.

- Decisions in `docs/spec.md` are final. Build them as written.
- Ask the owner about everything that is **not** in the spec and affects looks, behaviour, libraries, structure, privacy, security or cost.
- Small code details (names, file layout inside a folder, helper functions) are yours. List the notable ones in the pull request.
- Never add a feature that is not in the spec, not even a useful one. Write it under "Ideas" in the pull request.

## Unattended runs

When the owner says you work unattended, nobody answers for hours.

1. Work through the phases you were given, in order, on one branch.
2. If a question comes up, do not choose for the owner. Write it in the pull request under "Questions for the owner". Leave that part out and continue with everything that does not depend on it.
3. Stop early only if nothing is left that you can build without an answer, or if a phase still fails its checks after three real attempts. Say in the pull request what is broken. Do not start the next phase on a broken one.
4. Stop after the last phase you were given. Do not start another one.

## Git and GitHub

- Never push to `main` or `gh-pages`. Never merge. Never force-push.
- Work on the session's own branch. Every push to it is published as the preview.
- Commit in small steps and push after every commit, so no work is lost if the session stops.
- Open one **draft** pull request after the first phase and keep its description up to date.
- Commit messages and pull requests: short, simple English, say what changed and why.
- **No Claude notes anywhere on GitHub:** no "Co-Authored-By" line, no "Generated with" line, no session link, no session ID. This covers commits, pull requests, issues and comments. Check with `git log -1 --format=%B` after the first commit.
- **No personal details:** no names or private details of the owner or the users in code, README, commits or pull requests.
- Do not change `.github/workflows/publish.yml`, `.claude/settings.json` or this file. If one of them needs a change, write it under "Questions for the owner".

## Code

- Vue 3 with `<script setup lang="ts">`, strict TypeScript, no `any`.
- Order inside every Vue file: `<template>`, then `<script>`, then `<style>`.
- Only the libraries listed in the spec. Ask for any other.
- `src/model` knows nothing about Vue or the browser. All collage rules live there and have tests.
- The screen and the saved picture are both drawn from the same collage data. Never store pixels of the screen. Use fractions of the canvas.
- Every text the user sees comes from `src/locales/en.json`.
- Every colour, radius and font size comes from one file with CSS variables.
- No dead buttons: hide what does not work yet.
- No network requests at runtime except the app's own files.
- Comments explain why, not what.

## Commands

These scripts must exist from phase 1 on. The publishing workflow uses them.

- `npm run dev`: start the app
- `npm run check`: type check and all tests
- `npm run build`: build into `dist`, with the base path from the environment variable `BASE_PATH` (default `/`)

## Before you call a phase done

1. `npm run check` and `npm run build` pass.
2. Open the built app in Chrome (`$CHROME_PATH`) at 390 x 844 with touch. Go through every point under "Done when" of the phase.
3. Take screenshots, look at them and compare them with `docs/design-v2.png` (editor) or `docs/design.png` (everything else). Fix differences.
4. Read your own changes once as a strict reviewer. Fix real problems.
5. Update the pull request.

## Pull request description

Keep these headings:

- **Done:** one line per phase
- **Please test on the phone:** short steps, only what you could not test yourself (gestures, share menu, home screen, offline)
- **Questions for the owner**
- **Small decisions I made**
- **Known problems**
- **Ideas**
