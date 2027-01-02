# Chepi: specification, version 2

"Chepi" is the small piece of paper that patches a torn kite. The app does the same with photos: it sticks pieces together.

**Problem:** Collage apps have paid plans or watermarks, and no single app has every feature, so you need several.

**Goal:** One free, simple, lightweight collage app for the phone, without watermarks.

## 1. Basics

- **App type:** web app (PWA), added to the home screen.
- **Privacy:** photos are edited and stored only on the phone. Nothing is uploaded, nothing is tracked.
- **Offline:** the app opens and works without internet after the first visit.
- **Target device:** iPhone 17 Pro with iOS 27. Also tested on iPhone 13 Pro. Portrait phone screens come first. On wider screens the app stays centred and keeps its phone width.
- **Language:** English only, all texts in `src/locales/en.json`.
- **Extendable:** later versions add photo editing and AI that runs locally. Do not build these now, but do not block them.

### Libraries

| Library | For |
|---|---|
| vue, typescript, vite, @vitejs/plugin-vue, vue-tsc | The app itself |
| pinia | Shared state, including undo |
| vue-i18n | Texts |
| idb | Storage in IndexedDB |
| vite-plugin-pwa | Home screen app and offline use |
| @fontsource-variable/hanken-grotesk | The font, shipped with the app |
| @fontsource/caveat, @fontsource/dm-serif-display, @fontsource/lobster, @fontsource/rubik-mono-one, @fontsource/special-elite | Fonts for texts on the collage. Only the Latin files. They work offline, and their licence texts stay in the repo |
| vitest | Tests |
| playwright-core | Only for development: checks in the installed Chrome |

### Structure

| Folder in `src` | Job |
|---|---|
| `model` | Collage data and all rules for changing it. No Vue, no browser, fully tested |
| `layouts` | All layouts as data |
| `photos` | Opens photos and makes smaller copies |
| `render` | Draws the collage data as the saved picture, on a canvas |
| `storage` | Saves and loads collages |
| `stickers` | The sticker files, their list and their licence |
| `editor` | Editor screen, modes and gestures. The collage on screen is drawn with SVG |
| `ui` | Colours and shared pieces |
| `locales` | `en.json` |

A grid is a tree: rows that contain columns, or columns that contain rows, each with a size. Gaps and overlaps are then impossible by design.

Centre, Slanted and Wheel are kinds of arrangement of their own, next to grids and Polaroids. All their positions are fractions of the canvas.

## 2. Look

`docs/design-v2.png` shows the editor. `docs/design.png` shows everything else. If a picture and this text differ, the text counts. The pink dots in `docs/design-v2.png` are only an example, white stays the start colour. `docs/pattern-fit.png` shows the hearts between the photos, `docs/copy-and-edit.png` the buttons of stickers and texts, `docs/new-layouts.png` the layouts Centre, Slanted and Wheel. The buttons below the collages in that last picture are not part of the app. Delete has a trash can now instead of the X.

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

- **Pick photos:** the user chooses photos and then sees only layouts for that number. The previews show these photos, in the same places and with the same crop as in the finished collage, also in Polaroids. A place stays grey until its photo is ready. Layouts can be tapped at any time. The previews use the small copies of the photos, so that scrolling stays smooth.
- **Pick a layout:** the user chooses a number and an empty layout, then fills each slot with a tap. These previews stay grey, like the layout row in Frames.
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

**Centre, Slanted and Wheel:** see 3.14. They stand after the grids and before the Polaroids, in the layout row and on "Pick a layout".

**Polaroid layouts (9):** one for each number from 1 to 9, slightly tilted. Phase 6.

### 3.2 Photos

- Opened one after another. Each photo appears as soon as it is ready. The app stays usable and shows progress.
- Stored as a JPEG copy, at most 3000 px on the long side, quality 0.9. The rotation from the camera is respected.
- A photo that cannot be opened gives a clear message. The others continue.

### 3.3 Modes and menu

A toggle below the collage: **Pictures, Frames, Stickers, Text**.

**What a finger does**

- **Tap:** works in every mode. A tap on a sticker selects it and opens Stickers. A tap on a text selects it and opens Text, without the keyboard. Photos and Polaroids never switch the mode.
- **Dragging and two fingers:** only move the items of the open mode. In Pictures, a drag that starts on a sticker moves the photo behind it.
- The handles in Frames come first, those of the lines and the round ones of Centre, Slanted and Wheel.
- While the user picks a photo to swap with, or a waiting photo is selected, a tap goes to the photo and not to the sticker.
- The group that was last open in Stickers or Text stays open until the collage is closed.

**Rule for every mode:** choices on top, groups in the bottom row. No sub-menus and no Done button. Three looks with three meanings:

- Round icon with a label: does something (Remove).
- Tile: changes the collage at once.
- Word in the bottom row: only switches the group.

**Sizes at 390 px width**

| Part | Size |
|---|---|
| Mode toggle | 52 px high |
| Panel | 148 px plus the safe area at the bottom, 12 px padding on top |
| Choices | 76 px high, 16 px side padding, rows can be swiped |
| Groups | 44 px high, 15 px text, 12 px side padding, 2 px gap, radius 12 px, centred. In Stickers 14 px side padding, starting left, can be swiped |
| Active group | `#e5e4e0` and weight 600 |
| Chosen tile | 3 px ring in `#1f1d19` |
| Labels below icons and tiles | 14 px, weight 500 |

**Header:** back, undo and redo exactly in the middle, share icon on the right (44 x 44 px, square with an arrow up).

**Strip for waiting photos:** 56 px between collage and mode toggle, in every mode, only visible when needed. It shows the tray and "Opening photo 3 of 9".

### 3.4 Pictures mode

- Nothing selected: two lines centred in the whole panel: "Tap a photo to change it." and "Drag to move, pinch to zoom."
- Tapping a photo selects it and shows **Replace, Swap, Remove** as circles of 56 px in `#e5e4e0` with 28 px icons, 28 px apart, centred in the whole panel. No text below them.
- One finger moves the photo inside its frame, two fingers zoom, from 1x to 4x.
- The photo always fills its frame. It is never stretched, and no empty area can appear.
- At 1x it only moves along its longer side. When zoomed in, it moves in every direction.
- When a slot changes size, the chosen centre point stays in the middle whenever possible.
- **Swap:** tap Swap, then the other photo. Meanwhile a line below the buttons says "Tap the photo to swap with." Tapping Swap again cancels.
- **Remove:** the slot stays and shows a plus. Tapping it adds photos. Grids, Centre, Slanted and Wheel show the plus in Frames too, and a tap works there as well. Polaroids only show it in Pictures, see 3.6.
- **Several photos:** tapping an empty place lets the user choose several photos. The first goes into that place, the others into the other empty places in reading order, the rest into the tray. One trip to the library is one undo step. Replace and own stickers still take one picture.
- **At most 9 photos per collage**, including the tray. If more are chosen, the first ones are used and a message says so.

### 3.5 Frames mode, grids

Groups **Layout, Shape, Borders, Colour, Pattern**. Lines and Polaroids can always be moved in Frames mode, whatever group is open.

- **Layout:** one row with all layouts, tiles of 56 x 70 px. "1 photo", "2 photos" and so on stand in the row before their layouts. It opens at the current layout.
- **Shape:** the five shapes as white tiles with their name below.
- **Borders, Colour, Pattern:** see 3.8.
- Dragging a line changes only that row (or that column, in column layouts). The line between rows moves across the full width.
- A line snaps to the matching line of a neighbouring row within 5 px on screen and shows a guide. Outside 5 px, any gap stays.
- Snapped lines are not joined. They can be pulled apart again.
- No slot gets smaller than 15 percent of the short side.

### 3.6 Frames mode, Polaroids

- One finger moves. Two fingers or the corner handle resize and rotate.
- Tapping selects a Polaroid and brings it to the front, also an empty one. It never opens the photo menu, and empty Polaroids show no plus in Frames. Only while a waiting photo is selected, a tap puts it into the Polaroid, as in every mode.
- Two fingers work anywhere on the canvas for the selected Polaroid. It grows and turns around its own centre.
- It clicks to straight within 4 degrees.
- It may hang over the edge, and that part is cut off when saving. Its centre stays on the canvas.

### 3.7 Stickers mode

- **Library:** Microsoft Fluent Emoji, soft 3D look ("Color"), SVG, MIT licence. The licence text stays in the repo. An iPhone draws them correctly in the saved picture.
- **Amount:** 100, in the groups Party, Love, Nature, Food and Decoration. The list is in `src/stickers/library.ts`.
- **Own stickers:** PNGs with a transparent background, stored as PNGs of at most 2000 px on the long side. A picture without transparency gives a message.
- **Cut-outs:** copied in the Photos app, then added with the tile **Paste**. Backup: the tile **Photos** to choose a saved cut-out. Both are 72 x 68 px and only stand in Custom.
- **Custom:** the group after Recent. It shows Paste and Photos, then the last 20 imported stickers, newest first. Tapping one adds it again. While there are none, a short text next to the two tiles says that they appear here.
  - The list belongs to the whole app, not to one collage. Cut-outs from older collages are in it too.
  - A cut-out that was already imported is not stored or listed again. It moves to the front of Custom.
  - Its pictures stay stored, even if their collage is deleted. They are deleted when they leave the list and no collage uses them.
- **Recent:** the first group. It shows the last 20 used stickers, newest first, each only once, own cut-outs included. In a newly opened collage, Stickers opens in Recent. While the list is empty, a short text says that used stickers appear here. While Recent is open, tapping a sticker does not move it to the front of the row, so that a second tap hits the same one.
- **Deleting from the lists:** pressing and holding a sticker in Recent or Custom shows a small ✕ on every sticker in the row. The stickers wobble, but the ✕ stands still. Nothing wobbles if the phone is set to reduce motion. An Android phone also vibrates briefly. Safari on the iPhone has no vibration for web apps. Tapping a ✕ deletes that sticker at once. A tap anywhere else ends it, and in the row it adds nothing. The two lists are separate: a sticker that is deleted in one stays in the other. Collages keep their stickers. The stored picture is deleted when neither a list nor a collage uses it any more. Undo does not bring a sticker back to a list.
  - The list belongs to the whole app, not to one collage.
  - Pictures of own stickers in this list stay stored, even if their collage is deleted. They are deleted when they leave the list and no collage uses them.
- **Dragging:** a cut-out dragged from the Photos app and dropped on the collage becomes a sticker at that place, in every mode. It uses the same code as Paste.
- Same gestures as Polaroids. Stickers are always above the photos. A selected sticker shows a delete button and a copy button.
- **Copy:** makes a second one with the same size, angle and look, a little to the bottom right of the first one, like several stickers that are added one after another. If that place is taken, the next one is used, and where the canvas ends, a place to the top left. Its centre stays on the canvas. The new one is selected and lies at the front. One copy is one undo step. Texts have the same button, Polaroids do not.
- **Corners of the buttons,** for stickers and texts: delete top right, turn bottom right, copy top left and, only for texts, the pencil bottom left.
  - All look the same and have names for screen readers. While something is moved, all of them are hidden. Only the turn handle stays visible while a finger holds it.
  - No two buttons cover each other, and their touch areas do not overlap.
  - Delete has a trash can as its icon. An X could also mean "deselect".
  - The turn handle is always at a visible corner of the sticker: bottom right, otherwise bottom left, top right or top left. It changes places with the button there, but never while a finger holds it. Only if no corner is visible, it stays at the edge like the others.
  - All other buttons keep their corner. If the corner is outside the canvas, the button stays where the line around the sticker meets the edge of the canvas. If that is not possible either, it stays in the corner of the canvas. So all buttons can always be used. This is the same for the turn handle of Polaroids.
  - If two buttons come too close, they move apart.

### 3.8 Borders, colour and pattern

For the whole collage, in Frames mode:

- **Borders:** three sliders side by side: **Between** and **Outside** (0 to 6 percent of the short side) and **Corners** (0 to 10 percent). Hidden for Polaroids.
- **Colour:** one colour for lines, edge and background. Eight ready-made colours plus a free picker, as nine circles of 34 px in one row, without swiping, each with a 2 px ring in `#b5b0a6`: white `#ffffff`, cream `#f6efe2`, warm grey `#c7c4bc`, black `#1f1d19`, blush `#f2cfd0`, kite red `#b93a58`, sage `#a9bda0`, night blue `#2f4358`.
- **Polaroids:** frames stay white, with a soft shadow. Only the background behind them changes.
- All sizes are fractions of the canvas, so the saved picture has the same proportions as the screen.
- **Start values:** space and edge 2 percent of the short side, corners square, white, no pattern.

**Pattern:** None, Dots, Stripes, Checks, Squared paper, Scales, Confetti, Hearts, Stars, then a tile for an own photo. Tiles are 56 x 56 px with radius 12 px.

- The pattern lies behind everything: lines, edge, empty places and behind Polaroids. Hearts and Stars in grids are different, see below. Centre, Slanted and Wheel use the even pattern, as Polaroids do.
- Patterns always use the chosen colour, also in their tiles. Changing the colour keeps the pattern.
- The second colour is automatic: white -> `#c7c4bc`, cream -> `#a9bda0`, kite red -> `#f2cfd0`, night blue -> `#f6efe2`, all others -> white. For a very light own colour: `#c7c4bc`.
- **Own photo:** fills the background, centred and cropped, never stretched. No moving or zooming. Stored like the other photos, but it does not count as one of the 9. Tapping the tile again chooses another photo. "None" removes it. Tapping a colour replaces the photo with that colour.
- **Hearts and Stars in grids:** the photos never cut off a shape.
  - The shapes lie in one row in the middle of every border, between the photos and on the outside.
  - Their size is about two thirds of the width of that border, so they grow with the sliders Between and Outside. Without a border there are no shapes.
  - Where borders meet there is exactly one shape. Between two such points the shapes have even distances, about 2.4 times their size. Shapes never touch each other, and no photo covers one.
  - They follow when lines are dragged. Empty places show the plain colour, without shapes.
  - Saved collages with Hearts or Stars get this look too. Polaroids and the tiles in the menu keep the even pattern.
- Patterns are drawn in code, from one shared definition for screen and saved picture. No picture files.
- **Sizes:** the short side of the canvas is 732 units. In the tiles of the menu, one unit is 1 px.

| Pattern | Size in units |
|---|---|
| Dots | Distance about 18, circle radius 3.5. One line goes exactly through the middle, upright and level, and the outer lines are 7.3 from all four sides, in the middle of a border of 2 percent |
| Stripes | 45 degrees, each stripe 8 wide |
| Checks | Tile about 10, a vertical and a horizontal band of about 5, each with 50 percent opacity. All four sides start with a whole band, and one band lies exactly in the middle. So a border of 2 percent shows three checks |
| Squared paper | Tile 14, lines 1.2 wide |
| Scales | Tile 22, half circles with radius 11, every second row shifted by half a tile, lines 2 wide. The point between two scales lies exactly in the middle of the canvas |
| Confetti | Tile 32, two small circles and two small tilted bars |
| Hearts and Stars | Everywhere except in grids: tile 24, one shape about 10 wide in the middle |

### 3.9 Undo

- Undo and redo for every change to the collage. One drag is one step. Up to 50 steps.
- **The steps are saved with the collage,** at the same moment as the collage itself. After reopening it, also after closing the app, undo and redo continue where they were.
- They are stored apart from the collages and loaded only when a collage is opened, so that the start screen does not become slower.
- Only the 5 collages changed last keep their steps. For all others the steps are deleted.
- Pictures that only an undo or redo step still needs stay stored. They are deleted when no step, collage or sticker list needs them any more.
- If the phone has no space left, the steps of the other collages are deleted first, and the app tries again. Only then the message from 3.11 appears.
- Deleting a collage deletes its steps. A copy starts without steps.
- If the steps cannot be read, the collage still opens, just without them.

### 3.10 Sharing

- Tapping the **share icon** opens the phone's share menu directly, with the finished picture.
- iOS only allows this directly after a tap. So the picture is prepared in the background about one second after the last change, never during a gesture. Outdated pictures are thrown away. Gestures must not stutter.
- **Backup:** a screen with the finished picture, a **Share** button and a short text that says that pressing and holding the picture also saves it. It only appears if the picture is not ready yet, sharing is not available, or the share menu does not open. Closing the share menu is not an error.
- If sharing is not available, the backup screen only shows the press and hold text.
- If places are empty, the share icon asks first and says how many, with **Save anyway** and **Go back**. "Save anyway" then opens the share menu directly. Empty places stay blank in the saved picture.
- JPEG, 3000 px on the long side, quality 0.92, no watermark.

### 3.11 My collages

- This is the start screen. The latest collage is large, the others sit below in a row that can be swiped. Without collages, a short friendly text stands in their place.
- A collage is named by the day it was last changed: "Today", "Yesterday", "28 December". The large, latest collage also shows its number of photos, the small ones show only the day. Own names are not possible.
- Every collage saves itself after each change, also if the app is closed right after it.
- Tapping opens it. A small menu on each collage offers **Copy** and **Delete**.
- Delete asks first: "Delete this collage?" with **Delete** and **Keep**.
- If the phone has no space left, a clear message appears and the collage stays open.
- **Discard changes:** if everything is saved, there is no question when leaving. After pressing back, My collages shows a small message for 8 seconds: "Changes saved." with the button **Discard changes**. It blocks nothing. It only appears if the collage existed before this visit and was changed in it. The button brings back the collage as it was when it was opened. This counts as one undo step, so undo can bring the changes back.
- Ask iOS for protected storage with `navigator.storage.persist()`, but do not rely on it.

### 3.12 Updates

A new version loads in the background and is used the next time the app starts. Collages from every older version open unchanged.

### 3.13 Text mode

- Nothing selected: one dark button **Add text** in the middle of the panel.
- **Add text** puts a text in the middle of the collage and opens the keyboard. The user types in a field directly above the keyboard, and the collage shows the text live. Tapping Done or outside closes the field. An empty text is removed.
- Tapping a text selects it, tapping it again edits it, tapping beside it deselects it.
- A selected text shows a pencil button, which does the same as the second tap.
- Same gestures, corner handle, delete button and copy button as stickers, see 3.7. Text and stickers share one order and always lie above the photos. The touched one comes to the front.
- Line breaks only where the user makes them. A new text starts small enough to fit on the canvas.
- Groups **Font, Colour, Style**:
  - **Font:** tiles with "Aa", 72 x 60 px: Hanken Grotesk, Caveat 700, DM Serif Display, Lobster, Rubik Mono One, Special Elite.
  - **Colour:** the same nine circles as for the background.
  - **Style:** left, centre, right, and **Label**, which puts a rounded area behind the text. The label is white behind dark text and black (`#1f1d19`) behind light text.
- **Start values:** Hanken Grotesk, black, centred, label on.
- Letters that a font does not have, such as Urdu, use the phone's own font. The writing direction is found automatically.

### 3.14 Centre, Slanted and Wheel

`docs/new-layouts.png` shows them. For all three:

- All positions are fractions of the canvas, so they work in all five shapes.
- The previews show the user's own photos, as with the other layouts.
- Every place has its real outline. Photos are cropped to it, a tap only counts inside it, and the selection follows it. Where places lie on top of each other, the upper one gets the tap.
- The photo always fills the box around its place. Moving, zooming, Replace, Swap, Remove, the tray and choosing several photos work as in grids.
- Empty places show the plus in Pictures and in Frames.
- The handles are only visible in Frames: round, 26 px, `#1f1d19` with a white ring of 2.5 px, touch area 44 px. They come before stickers. One drag is one undo step and must not stutter.
- Between and Outside work as in grids. Corners rounds the corners of places with straight sides. Circle and heart do not change.
- Colours, patterns and the background photo work as in grids, but Hearts and Stars use the even pattern.
- Screen and saved picture use the same outlines.

**Centre, for 2, 3, 5, 7 and 9 photos**

- One photo lies in a shape in the middle of the canvas, on top of a grid with the others.
- Three layouts for each number: Diamond, Circle, Heart.
- Rows of the grid below, all equal and without line handles:

| Photos | Rows |
|---|---|
| 2 | 1 |
| 3 | 1, 1 |
| 5 | 2, 2 |
| 7 | 2, 2, 2 |
| 9 | 3, 2, 3 |

- The first photo goes into the shape, the others into the grid in reading order.
- The gap around the shape is as wide as Between.
- One handle at the right side of the shape changes its size. The shape stays in the middle.
- **Diamond:** keeps the proportions of the canvas. From 30 percent up to the point where its tips touch the outer border, so that 5 photos give one diamond and four triangles. Starts at 62 percent.
- **Circle and heart:** from 26 to 93 percent of the short side, but never over the outer border. They start at 53 percent.
- **Outline of the heart,** where 46 units are half of its width: `M0 44C-22 26 -46 8 -46 -16A24 24 0 0 1 0 -26A24 24 0 0 1 46 -16C46 8 22 26 0 44z`

**Slanted, for 2 to 9 photos**

- Stripes with tilted lines between them. 2 to 5 photos: one row. 6: 3 and 3. 7: 4 and 3. 8: 4 and 4. 9: 3, 3 and 3. The rows have equal heights.
- Every line has a handle near its upper and its lower end. Each end moves on its own, to the left and right.
- Lines start evenly spread, with the upper end 9 percent of the canvas width to the right and the lower end 9 percent to the left. Every second row leans the other way.
- Neighbouring ends stay at least 10 percent of the canvas width apart, also from the sides. Lines never cross.

**Wheel, for 3 to 7 photos**

- Slices that meet in one point. One handle on this point moves it.
- The point starts at 50 percent of the width and 46 percent of the height, and stays between 28 and 72 percent in both directions.
- The outer ends of the lines stay fixed at the edge of the canvas, at equal angles seen from its middle. With 3, 5 and 7 photos one line points straight up, with 4 and 6 photos no line does.
- The slices follow clockwise. The first one starts at the first line to the right of the top, or at the line that points straight up.

## 4. Publishing

`.github/workflows/publish.yml` already exists.

- `main` is the real app at `/<repo>/`. Every other branch is the preview at `/<repo>/preview/`.
- Both share one web address and therefore one storage area. The preview must not touch the real app: give the database, caches and every other stored key a prefix that depends on the base path.
- The service worker of the real app must ignore everything under `preview/`.
- The preview is called "Chepi preview" on the home screen.

## 5. Phases

Phases 1 to 8 are version 1 and finished. Their texts describe what was built then. Where section 3 says something else, section 3 counts.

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

### Phase 9: new menu, share icon, several photos

- **Problem:** buttons that look the same do different things, the panel wastes space, saving needs two screens, and every photo needs its own trip to the library.
- **Build:** 3.3 without Text, 3.5 without Pattern, the Borders and Colour of 3.8, 3.10, and several photos at once from 3.4.
- **Done when:** the screens match `docs/design-v2.png` at 390 x 844, undo and redo are exactly centred, nothing needs a Done button, and four photos chosen at once fill four places.

### Phase 10: recent stickers, dragging test

- **Problem:** often used stickers must be searched again, and cut-outs take many steps.
- **Build:** Recent and Dragging from 3.7. Keep dragging small. The owner tests it. If it fails, remove it in the same pull request.
- **Done when:** recent stickers are still there after closing the app, and no stored picture gets lost or stays behind without use.

### Phase 11: patterns and photo as background

- **Problem:** plain colours look boring for occasions.
- **Build:** Pattern from 3.8.
- **Done when:** pattern and photo look the same on screen and in the saved picture (automatic comparison), without visible seams, in every shape.

### Phase 12: text

- **Problem:** nobody can write "Happy Birthday" on a collage.
- **Build:** 3.13.
- **Done when:** every font, colour and style looks the same on screen and in the saved picture, also with umlauts, several lines and Urdu, and texts are still there after closing the app.

### Phase 13: five small improvements

- **Problem:** stickers and texts only react in their own mode, the layout previews are only grey boxes, nothing shows how to edit a text, equal stickers must be added and resized one by one, and the photos cut off parts of the hearts.
- **Build:** the taps in 3.3, the photos in the previews from 3.1, the pencil and copy buttons from 3.7 and 3.13, and Hearts and Stars in grids from 3.8.
- **Done when:**
  - Stickers and texts can be tapped in all four modes, also where they cover a photo, a line or an empty place.
  - The previews with 1, 5 and 9 photos match the collage that opens.
  - The pencil and copy buttons work for small, turned and overlapping items and at every edge of the canvas.
  - Hearts and Stars look the same on screen and in the saved picture (automatic comparison), in every shape, with thin and wide borders and with dragged lines.
  - Everything can be undone, and old collages still open.

### Phase 14: undo survives, empty Polaroids

- **Problem:** after pressing back, the undo steps are gone, so a mistake is permanent. And a tap on an empty Polaroid in Frames opens the photo menu, so nobody can arrange the canvas first.
- **Build:** 3.9, "Discard changes" from 3.11, and the taps on Polaroids from 3.6.
- **Done when:** undo works after going back and after closing the app, also for a removed photo. "Discard changes" can itself be undone. No picture is lost or stays behind without use. Empty Polaroids can be sorted in Frames without the photo menu.

### Phase 15: three new layouts

- **Problem:** there are only grids and Polaroids. Users want more playful layouts that they can adjust themselves.
- **Build:** everything in 3.14.
- **Done when:** all three look like `docs/new-layouts.png` at 390 x 844 and work in all five shapes, with thin and wide borders and round corners. Screen and saved picture match (automatic comparison). Photos survive changing between all kinds of layouts. Everything can be undone, and dragging is smooth with 9 photos.

In every phase, old saved collages must open unchanged. This is tested.

## 6. Not in version 2

Special text styles, moving the background photo, more sticker packs, "show whole photo" button, photo editing, AI, second language.
