# Chepi: specification, version 1

"Chepi" is the small piece of paper that patches a torn kite. The app does the same with photos: it sticks pieces together.

**Problem:** Collage apps have paid plans or watermarks, and no single app has every feature, so you need several.

**Goal:** One free, simple, lightweight collage app for the phone, without watermarks.

## 1. Basics

- **App type:** web app (PWA), added to the home screen.
- **Privacy:** photos are edited and stored only on the phone. Nothing is uploaded, nothing is tracked.
- **Offline:** the app opens and works without internet after the first visit.
- **Target device:** iPhone 17 Pro with iOS 27. Also tested on iPhone 13 Pro. Portrait phone screens come first. On wider screens the app stays centred and keeps its phone width.
- **Language:** English only, all texts in `src/locales/en.json`.
- **Extendable:** later versions add text, photo editing and AI that runs locally. Do not build these now, but do not block them.

### Libraries

| Library | For |
|---|---|
| vue, typescript, vite, @vitejs/plugin-vue, vue-tsc | The app itself |
| pinia | Shared state, including undo |
| vue-i18n | Texts |
| idb | Storage in IndexedDB |
| vite-plugin-pwa | Home screen app and offline use |
| @fontsource-variable/hanken-grotesk | The font, shipped with the app |
| vitest | Tests |
| playwright-core | Only for development: checks in the installed Chrome |

### Structure

| Folder in `src` | Job |
|---|---|
| `model` | Collage data and all rules for changing it. No Vue, no browser, fully tested |
| `layouts` | Grids and Polaroid layouts as data |
| `photos` | Opens photos and makes smaller copies |
| `render` | Draws the collage data as the saved picture, on a canvas |
| `storage` | Saves and loads collages |
| `stickers` | The sticker files, their list and their licence |
| `editor` | Editor screen, modes and gestures. The collage on screen is drawn with SVG |
| `ui` | Colours and shared pieces |
| `locales` | `en.json` |

A grid is a tree: rows that contain columns, or columns that contain rows, each with a size. Gaps and overlaps are then impossible by design.

## 2. Look

See `docs/design.png`.

- One warm grey in five shades separates the areas: `#f1f0ee`, `#e5e4e0`, `#d8d5d0`, `#c7c4bc`, `#b5b0a6`. No borders and no shadows between areas.
- Text and main buttons: `#1f1d19`. Text on main buttons: `#ffffff`.
- The active mode has the same shade as the tools below it.
- Font: Hanken Grotesk. Weights 400, 500, 600.
- Buttons are at least 44 px high. Icons are simple line icons as inline SVG.
- Light look only.
- Icon: `public/icon.svg` and the PNG files next to it.
- iOS 27 can blur the top of home screen apps. Keep the area above `env(safe-area-inset-top)` plain and free of controls.

## 3. Features

### 3.1 Starting a collage

- **Pick photos:** the user chooses photos and then sees only layouts for that number.
- **Pick a layout:** the user chooses a number and an empty layout, then fills each slot with a tap.
- **1 to 9 photos.** If more are chosen, the first 9 are used and a message says so.
- **Canvas shapes:** 1:1, 4:5, 9:16, 2:3, 3:2. Default 4:5.
- Layout and shape can be changed at any time. The photos move along in order. Extra photos wait in a tray and are not lost.
- **Tray:** tapping a waiting photo selects it. Tapping a photo in the collage then swaps the two, tapping an empty slot fills it. Tapping the waiting photo again cancels. This is one undo step.

**Grids (22).** "Rows 2+3" means two photos in the top row and three in the bottom row. Equal sizes unless noted.

| Photos | Layouts |
|---|---|
| 1 | Single photo |
| 2 | Side by side; stacked |
| 3 | Columns 1+2; rows 1+2; three in a row; three stacked |
| 4 | Rows 2+2; rows 1+3, top twice as high; columns 1+3, left twice as wide |
| 5 | Rows 2+3; columns 2+3; rows 1+4, top twice as high |
| 6 | Rows 2+2+2; rows 3+3; rows 1+2+3, top 1.4 times as high |
| 7 | Rows 2+3+2; columns 2+3+2 |
| 8 | Rows 2+3+3; columns 3+2+3 |
| 9 | Rows 3+3+3; rows 2+3+4 |

**Polaroid layouts (9):** one for each number from 1 to 9, slightly tilted. Phase 6.

### 3.2 Photos

- Opened one after another. Each photo appears as soon as it is ready. The app stays usable and shows progress.
- Stored as a JPEG copy, at most 3000 px on the long side, quality 0.9. The rotation from the camera is respected.
- A photo that cannot be opened gives a clear message. The others continue.

### 3.3 Modes

A toggle below the collage: **Pictures, Frames, Stickers**. Each mode only moves its own items. Modes that are not built yet are hidden.

### 3.4 Pictures mode

- Tapping a photo selects it and shows **Replace, Swap, Remove**.
- One finger moves the photo inside its frame, two fingers zoom, from 1x to 4x.
- The photo always fills its frame. It is never stretched, and no empty area can appear.
- At 1x it only moves along its longer side. When zoomed in, it moves in every direction.
- When a slot changes size, the chosen centre point stays in the middle whenever possible.
- **Swap:** tap Swap, then the other photo. Tapping Swap again cancels.
- **Remove:** the slot stays and shows a plus. Tapping it adds a photo.

### 3.5 Frames mode, grids

- Shows **Layout, Shape, Style**.
- Dragging a line changes only that row (or that column, in column layouts). The line between rows moves across the full width.
- A line snaps to the matching line of a neighbouring row within 5 px on screen and shows a guide. Outside 5 px, any gap stays.
- Snapped lines are not joined. They can be pulled apart again.
- No slot gets smaller than 15 percent of the short side.

### 3.6 Frames mode, Polaroids

- One finger moves. Two fingers or the corner handle resize and rotate.
- Tapping selects a Polaroid and brings it to the front. Two fingers then work anywhere on the canvas. It grows and turns around its own centre.
- It clicks to straight within 4 degrees.
- It may hang over the edge, and that part is cut off when saving. Its centre stays on the canvas.

### 3.7 Stickers mode

- **Library:** Microsoft Fluent Emoji, soft 3D look ("Color"), SVG, MIT licence. The licence text stays in the repo. An iPhone draws them correctly in the saved picture.
- **Amount:** 100, in the groups Party, Love, Nature, Food and Decoration. The list is in `src/stickers/library.ts`.
- **Own stickers:** PNGs with a transparent background, stored as PNGs of at most 2000 px on the long side. A picture without transparency gives a message.
- **Cut-outs:** copied in the Photos app, then added with a **Paste** button. Backup: choose a saved cut-out.
- Same gestures as Polaroids. Stickers are always above the photos. A selected sticker shows a delete button.

### 3.8 Style

Behind the **Style** button, for the whole collage:

- **Grids:** sliders for space between photos and outer edge (0 to 6 percent of the short side) and round corners (0 to 10 percent).
- **Colour:** one colour for lines, edge and background. Eight ready-made colours plus a free picker: white `#ffffff`, cream `#f6efe2`, warm grey `#c7c4bc`, black `#1f1d19`, blush `#f2cfd0`, kite red `#b93a58`, sage `#a9bda0`, night blue `#2f4358`.
- **Polaroids:** only the background colour. Frames stay white, with a soft shadow.
- All sizes are fractions of the canvas, so the saved picture has the same proportions as the screen.
- **Start values:** space and edge 2 percent of the short side, corners square, white.

### 3.9 Undo

- Undo and redo for every change to the collage. One drag is one step. Up to 50 steps.
- The history lasts until the collage is closed.

### 3.10 Saving and sharing

- **Save** opens a screen with the finished picture. **Share** opens the phone's share menu. A short text says that pressing and holding the picture also saves it.
- If slots are empty, **Save** asks first and says how many, with **Save anyway** and **Go back**. Empty slots stay blank in the saved picture.
- JPEG, 3000 px on the long side, quality 0.92, no watermark.
- If sharing is not available, only the press and hold text is shown.
- Create the picture before the user taps Share. iOS only opens the share menu directly after a tap.

### 3.11 My collages

- This is the start screen. The latest collage is large, the others sit below in a row that can be swiped. Without collages, a short friendly text stands in their place.
- A collage is named by the day it was last changed: "Today", "Yesterday", "28 December". The large, latest collage also shows its number of photos, the small ones show only the day. Own names are not possible.
- Every collage saves itself after each change, also if the app is closed right after it.
- Tapping opens it. A small menu on each collage offers **Copy** and **Delete**.
- Delete asks first: "Delete this collage?" with **Delete** and **Keep**.
- If the phone has no space left, a clear message appears and the collage stays open.
- Ask iOS for protected storage with `navigator.storage.persist()`, but do not rely on it.

### 3.12 Updates

A new version loads in the background and is used the next time the app starts.

## 4. Publishing

`.github/workflows/publish.yml` already exists.

- `main` is the real app at `/<repo>/`. Every other branch is the preview at `/<repo>/preview/`.
- Both share one web address and therefore one storage area. The preview must not touch the real app: give the database, caches and every other stored key a prefix that depends on the base path.
- The service worker of the real app must ignore everything under `preview/`.
- The preview is called "Chepi preview" on the home screen.

## 5. Phases

### Phase 1: foundation

- **Build:** project setup, colours, font, start screen in its empty state, text file, tests, home screen app, offline use, short README without personal details.
- **Done when:** the built app matches the look of the start screen, opens offline, works under `/chepi/` and `/chepi/preview/`, and the checks pass.

### Phase 2: photos and layouts

- **Build:** collage data with undo in mind, photo import, 22 grids, 5 shapes, both ways to start, Frames mode with Layout and Shape only, tray for extra photos.
- **Done when:** every grid is correct in every shape (automatic test), photos always fill their slots, and 9 photos with 24 megapixels appear one after another without freezing the app.

### Phase 3: Pictures mode and undo

- **Build:** everything in 3.4 and 3.9.
- **Done when:** no empty area can appear at any position or zoom (automatic test with many random values), every change can be undone and redone, and the page itself never scrolls or zooms during a gesture.

### Phase 4: save, share and My collages

- **Build:** everything in 3.10 and 3.11.
- **Done when:** the saved picture matches the screen for several layouts and shapes (automatic comparison), a collage is complete after closing and reopening the app, and a full storage gives a message.

### Phase 5: lines and style

- **Build:** the rest of 3.5, and 3.8.
- **Ask first:** smallest slot size, the eight ready-made colours.
- **Done when:** gaps and overlaps are impossible, gaps above 5 px stay, and borders have the same proportions in the saved picture.

### Phase 6: Polaroids

- **Build:** the 9 Polaroid layouts and 3.6.
- **Done when:** a Polaroid can never get lost outside the canvas, and the saved picture matches the screen.

### Phase 7: stickers

- **Build:** everything in 3.7.
- **Ask first:** the list of stickers.
- **Check first:** whether iOS draws the SVG stickers correctly in the saved picture. If not, ask whether to use large PNGs instead.
- **Done when:** stickers look the same on screen and in the saved picture, and pasted cut-outs keep their transparent background.

### Phase 8: finish

- **Build:** fixes, missing messages, readable contrast, button names for screen readers, final README.
- **Done when:** the whole spec is tested on the target device, including 9 photos with 24 megapixels.

## 6. Not in version 1

Text, photo editing, AI, pattern or photo backgrounds, more sticker packs, "show whole photo" button, second language.
