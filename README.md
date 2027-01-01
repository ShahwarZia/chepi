# Chepi

A free, simple collage app for the phone, without watermarks.

"Chepi" is the small piece of paper that patches a torn kite. The app does the same with photos: it sticks pieces together.

- **Private:** photos never leave the phone. No account, no tracking, no server.
- **Offline:** works without internet after the first visit.
- **Home screen:** open the app in Safari, tap Share, then "Add to Home Screen".

## Development

Needs Node 22 or newer.

| Command | What it does |
|---|---|
| `npm install` | Installs the libraries |
| `npm run dev` | Starts the app |
| `npm run check` | Type check and unit tests |
| `npm run build` | Builds into `dist`. `BASE_PATH` sets the base path, default `/` |
| `npm run check:browser` | Builds the app and tests it in Chrome. `CHROME_PATH` sets the browser |

What the app does and how it looks: [docs/spec.md](docs/spec.md) and [docs/design.png](docs/design.png).
