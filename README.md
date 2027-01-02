# Chepi

A free, simple collage app for the phone, without watermarks.

"Chepi" is the small piece of paper that patches a torn kite. The app does the same with photos: it sticks pieces together.

- **Private:** photos never leave the phone. No account, no tracking, no server.
- **Offline:** works without internet after the first visit.
- **Home screen:** open the app in Safari, tap Share, then "Add to Home Screen".

## What it can do

- **Collages** with 1 to 9 photos, in 22 grids, 28 playful layouts (a shape in the middle, tilted stripes, a wheel) and 9 Polaroid layouts, in five canvas shapes.
- **Pictures:** move and zoom each photo in its place, replace, swap or remove it.
- **Frames:** change the layout and the shape, move the lines, set the borders, round corners and colour, and put a pattern or a photo behind everything. Round handles adjust the playful layouts. Polaroids can be moved, resized and turned.
- **Stickers:** 100 stickers, and your own cut-outs from the Photos app. A copy button makes a second one of the same size.
- **Text:** in six fonts, in any colour, with or without a label behind it.
- **Undo and redo** for every change, also after closing the app.
- **Share** opens the share menu of the phone with the finished picture, a JPEG with 3000 px on the long side.
- Every collage is kept on the phone and can be changed later.

The collages are stored only in the browser of the phone. Deleting the app or the website data also deletes them, so save finished pictures to your photos.

## Development

Needs Node 22 or newer.

| Command | What it does |
|---|---|
| `npm install` | Installs the libraries |
| `npm run dev` | Starts the app |
| `npm run check` | Type check and unit tests |
| `npm run build` | Builds into `dist`. `BASE_PATH` sets the base path, default `/` |
| `npm run check:browser` | Builds the app and tests it in Chrome. `CHROME_PATH` sets the browser |

- What the app does, how it is built and all decisions: [docs/spec.md](docs/spec.md)
- How it looks: [docs/design-v2.png](docs/design-v2.png) for the editor, [docs/design.png](docs/design.png) for everything else
- `main` is published as the real app, every other branch as the preview. See `.github/workflows/publish.yml`.

## Credits

- Stickers: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft, [MIT licence](src/stickers/LICENSE.txt)
- Font: [Hanken Grotesk](https://fontsource.org/fonts/hanken-grotesk), [SIL Open Font License 1.1](src/text/licences/hanken-grotesk.txt)
- Fonts for texts: [Caveat](src/text/licences/caveat.txt), [DM Serif Display](src/text/licences/dm-serif-display.txt), [Lobster](src/text/licences/lobster.txt) and [Rubik Mono One](src/text/licences/rubik-mono-one.txt), SIL Open Font License 1.1, and [Special Elite](src/text/licences/special-elite.txt), Apache License 2.0
