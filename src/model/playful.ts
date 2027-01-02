import type { Rect, Size } from './canvas'
import { divide, type GridSpacing } from './grid'
import {
  type Corner,
  bezier,
  boxAround,
  CURVE_STEP,
  cutOut,
  cutToRect,
  moveOut,
  type Outline,
  roundCorners,
  tidy,
} from './outline'
import type { Point } from './placement'
import type { Place } from './polaroids'

export type CentreShape = 'diamond' | 'circle' | 'heart'

/**
 * One photo in a shape in the middle, on top of a grid with equal rows. `size` is a fraction of the canvas
 * for a diamond, and of its short side for a circle and a heart. It is the wish of the user: wider borders
 * can make the shape smaller, and it grows again afterwards.
 */
export type Centre = { direction: 'centre'; shape: CentreShape; size: number; rows: number[] }

/** Where a line between two stripes begins and ends, as fractions of the width of the canvas. */
export type SlantedLine = { top: number; bottom: number }

/** Rows of stripes. Each row has its lines from left to right. */
export type Slanted = { direction: 'slanted'; rows: SlantedLine[][] }

/** Slices that meet in one point, a fraction of the canvas. */
export type Wheel = { direction: 'wheel'; x: number; y: number; slices: number }

export type Playful = Centre | Slanted | Wheel

export type Spacing = GridSpacing & { corners?: number }

/** Something that a finger can move. */
export type Handle =
  | { kind: 'size' }
  | { kind: 'end'; row: number; line: number; end: 'top' | 'bottom' }
  | { kind: 'point' }

/** The ends of two lines stay this far apart, as a fraction of the width of the canvas. */
const MIN_STRIPE = 0.1
const WHEEL_RANGE = { min: 0.28, max: 0.72 }
/** The smallest and the largest size. Borders can limit it even more. */
const SIZES = { diamond: { min: 0.3, max: 1 }, circle: { min: 0.26, max: 0.93 }, heart: { min: 0.26, max: 0.93 } }

/**
 * Without space between them, photos often meet inside one pixel, and the background would shine through
 * as a thin line. So each one reaches a little under the next one.
 */
const OVERLAP = 0.004
/** An area smaller than this, as a fraction of a square of the short side, cannot be seen. */
const SMALLEST = 2e-5

export function playfulCount(arrangement: Playful): number {
  switch (arrangement.direction) {
    case 'centre':
      return 1 + arrangement.rows.reduce((sum, count) => sum + count, 0)
    case 'slanted':
      return arrangement.rows.reduce((sum, lines) => sum + lines.length + 1, 0)
    case 'wheel':
      return arrangement.slices
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

function measure({ gap, edge, corners = 0 }: Spacing, canvas: Size) {
  const shortSide = Math.min(canvas.width, canvas.height)
  const area = {
    x: edge * shortSide,
    y: edge * shortSide,
    width: canvas.width - 2 * edge * shortSide,
    height: canvas.height - 2 * edge * shortSide,
  }
  return {
    shortSide,
    area,
    center: { x: canvas.width / 2, y: canvas.height / 2 },
    /** Negative if the photos have to overlap. */
    gap: (gap > 0 ? gap : -OVERLAP) * shortSide,
    radius: corners * shortSide,
  }
}
type Measure = ReturnType<typeof measure>

/** The photo fills the box around its place. If nothing of a place is visible, that is `hidden`. */
function placeOf(outline: Outline, { shortSide, radius }: Measure, hidden: Rect): Place {
  const clean = tidy(outline, SMALLEST * shortSide * shortSide)
  const box = boxAround(clean) ?? hidden
  return { frame: box, photo: box, angle: 0, outline: clean.map((line) => roundCorners(line, radius)) }
}

// --- Centre --------------------------------------------------------------------------------------

/** The right half of the heart, from the top to the tip. 46 units are half of its width. */
const HALF_HEART: Point[] = (() => {
  const [start, end, radius] = [{ x: 0, y: -26 }, { x: 46, y: -16 }, 24]
  const [x, y] = [end.x - start.x, end.y - start.y]
  const length = Math.hypot(x, y)
  const away = Math.sqrt(radius ** 2 - (length / 2) ** 2) / length
  // The middle of the smaller arc that goes clockwise
  const middle = { x: start.x + x / 2 - y * away, y: start.y + y / 2 + x * away }
  const from = Math.atan2(start.y - middle.y, start.x - middle.x)
  const to = Math.atan2(end.y - middle.y, end.x - middle.x)
  const steps = Math.ceil((to - from) / CURVE_STEP)
  const arc = Array.from({ length: steps }, (_, step) => {
    const angle = from + ((to - from) * step) / steps
    return { x: middle.x + radius * Math.cos(angle), y: middle.y + radius * Math.sin(angle) }
  })
  return [...arc, ...bezier(end, { x: 46, y: 8 }, { x: 22, y: 26 }, { x: 0, y: 44 }, 40)]
})()
const HEART_WIDTH = Math.max(...HALF_HEART.map(({ x }) => x))
const HEART_HEIGHT = Math.max(...HALF_HEART.map(({ y }) => Math.abs(y)))

/** Where the right side of the heart is on the height of its middle */
const HEART_SIDE = (() => {
  const below = HALF_HEART.findIndex(({ x, y }) => x > 40 && y > 0)
  const [a, b] = [HALF_HEART[below - 1]!, HALF_HEART[below]!]
  return (a.x + ((b.x - a.x) * -a.y) / (b.y - a.y)) / 46
})()

/** Half of the width and height of the shape as it is drawn. */
function halves({ shape, size }: Centre, { shortSide, area, center }: Measure): { x: number; y: number } {
  const wish = clamp(size, SIZES[shape].min, SIZES[shape].max)
  // Each tip of a diamond stops at the border for itself, so that at the end all four touch it.
  if (shape === 'diamond') {
    return { x: Math.min(wish * center.x, area.width / 2), y: Math.min(wish * center.y, area.height / 2) }
  }
  const [width, height] = shape === 'heart' ? [HEART_WIDTH / 46, HEART_HEIGHT / 46] : [1, 1]
  const half = Math.min((wish * shortSide) / 2, area.width / 2 / width, area.height / 2 / height)
  return { x: half, y: half }
}

/** The line around the shape, `away` from it. Only the corners of a diamond can be round. */
function shapeLine(centre: Centre, measured: Measure, away: number): Corner[] {
  const { center, radius } = measured
  const half = halves(centre, measured)
  if (centre.shape === 'circle') {
    const steps = Math.ceil((2 * Math.PI) / CURVE_STEP)
    return Array.from({ length: steps }, (_, step) => {
      const angle = (2 * Math.PI * step) / steps
      return {
        x: center.x + (half.x + away) * Math.cos(angle),
        y: center.y + (half.y + away) * Math.sin(angle),
        smooth: true as const,
      }
    })
  }
  if (centre.shape === 'diamond') {
    const larger = 1 + away * Math.hypot(1 / half.x, 1 / half.y)
    const [x, y] = [half.x * larger, half.y * larger]
    const points = [[0, -y], [x, 0], [0, y], [-x, 0]] as const
    return roundCorners(points.map(([dx, dy]) => ({ x: center.x + dx, y: center.y + dy })), radius)
  }
  const scale = half.x / 46
  const right = toMiddle(moveOut(HALF_HEART.map(({ x, y }) => ({ x: x * scale, y: y * scale })), away))
  const left = right.slice(1, -1).reverse().map(({ x, y }) => ({ x: -x, y }))
  return [...right, ...left].map(({ x, y }) => ({ x: center.x + x, y: center.y + y, smooth: true as const }))
}

/** Both ends of the right half of a heart have to lie in the middle, where the left half begins. */
function toMiddle(line: Point[]): Point[] {
  const first = line.findIndex(({ x }) => x > 0)
  const last = line.findLastIndex(({ x }) => x > 0)
  const meet = (a: Point, b: Point) => ({ x: 0, y: a.y - (a.x * (b.y - a.y)) / (b.x - a.x) })
  const inner = line.slice(first, last + 1)
  const start = first > 0 ? meet(line[first - 1]!, line[first]!) : meet(inner[0]!, inner[1]!)
  const end = last < line.length - 1 ? meet(line[last]!, line[last + 1]!) : meet(inner.at(-2)!, inner.at(-1)!)
  return [start, ...inner, end]
}

/** Equal parts of a length. Parts without a gap overlap, but not at the two ends. */
function parts(start: number, length: number, count: number, gap: number): { start: number; length: number }[] {
  const space = Math.max(gap, 0)
  const under = Math.max(-gap, 0) / 2
  return divide(length, 0, space, Array<number>(count).fill(1), 0).map((part, index) => {
    const before = index > 0 ? under : 0
    const after = index < count - 1 ? under : 0
    return { start: start + part.start - before, length: part.length + before + after }
  })
}

function centrePlaces(centre: Centre, measured: Measure): Place[] {
  const { area, gap } = measured
  const line = shapeLine(centre, measured, 0)
  // A hair more, so that a tip that touches the border clearly crosses it.
  const around = shapeLine(centre, measured, gap + 0.01)
  const cells = parts(area.y, area.height, centre.rows.length, gap).flatMap((row, index) =>
    parts(area.x, area.width, centre.rows[index]!, gap).map((cell) => ({
      x: cell.start,
      y: row.start,
      width: cell.length,
      height: row.length,
    })),
  )
  const box = boxAround([line])!
  return [
    { frame: box, photo: box, angle: 0, outline: [line] },
    ...cells.map((cell) => placeOf(cutOut(cell, around), measured, cell)),
  ]
}

// --- Slanted -------------------------------------------------------------------------------------

function slantedPlaces({ rows }: Slanted, canvas: Size, measured: Measure): Place[] {
  const { area, gap } = measured
  return parts(area.y, area.height, rows.length, gap).flatMap(({ start: y, length: height }, index) => {
    const lines = rows[index]!
    /** A line with its side `side` of the gap: -1 is left of it, 1 right of it. */
    const beside = ({ top, bottom }: SlantedLine, side: -1 | 1) => {
      const [x1, x2] = [top * canvas.width, bottom * canvas.width]
      const away = ((side * gap) / 2) * Math.hypot(1, (x2 - x1) / height)
      return { top: x1 + away, bottom: x2 + away }
    }
    const row = { x: area.x, y, width: area.width, height }
    return Array.from({ length: lines.length + 1 }, (_, stripe) => {
      const [before, after] = [lines[stripe - 1], lines[stripe]]
      const left = before ? beside(before, 1) : { top: area.x, bottom: area.x }
      const right = after ? beside(after, -1) : { top: area.x + area.width, bottom: area.x + area.width }
      return placeOf([stripeBetween(left, right, row)], measured, row)
    })
  })
}

/** With wide gaps and very tilted lines, the two sides can cross. Only the part before that is a stripe. */
function stripeBetween(left: SlantedLine, right: SlantedLine, row: Rect): Corner[] {
  const [above, below] = [right.top - left.top, right.bottom - left.bottom]
  const at = (share: number) => ({ x: left.top + (left.bottom - left.top) * share, y: row.y + row.height * share })
  const [bottom, top] = [row.y + row.height, row.y]
  const tip = at(above / (above - below))
  const line: Corner[] =
    above <= 0 && below <= 0
      ? []
      : above <= 0
        ? [tip, { x: right.bottom, y: bottom }, { x: left.bottom, y: bottom }]
        : below <= 0
          ? [{ x: left.top, y: top }, { x: right.top, y: top }, tip]
          : [
              { x: left.top, y: top },
              { x: right.top, y: top },
              { x: right.bottom, y: bottom },
              { x: left.bottom, y: bottom },
            ]
  return cutToRect(line, row)
}

// --- Wheel ---------------------------------------------------------------------------------------

/** Where the lines end on the edge of the canvas, clockwise. The ends do not move with the point. */
export function wheelEnds(slices: number, canvas: Size): Point[] {
  const [x, y] = [canvas.width / 2, canvas.height / 2]
  return Array.from({ length: slices }, (_, index) => {
    const angle = (2 * Math.PI * (slices % 2 ? index : index + 0.5)) / slices
    const [dx, dy] = [Math.sin(angle), -Math.cos(angle)]
    const far = Math.min(x / Math.abs(dx), y / Math.abs(dy))
    return { x: x + dx * far, y: y + dy * far }
  })
}

function wheelPlaces(wheel: Wheel, canvas: Size, measured: Measure): Place[] {
  const { area, gap } = measured
  const point = { x: wheel.x * canvas.width, y: wheel.y * canvas.height }
  const angles = wheelEnds(wheel.slices, canvas).map(({ x, y }) => Math.atan2(y - point.y, x - point.x))
  const far = 10 * (canvas.width + canvas.height)
  return angles.map((from, index) => {
    const to = angles[(index + 1) % angles.length]!
    const sweep = (((to - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    // The tip moves away from the point until both sides are half a gap away from their lines.
    const away = gap / 2 / Math.sin(sweep / 2)
    const tip = { x: point.x + away * Math.cos(from + sweep / 2), y: point.y + away * Math.sin(from + sweep / 2) }
    const steps = Math.ceil(sweep / (Math.PI / 6))
    const outside = Array.from({ length: steps + 1 }, (_, step) => {
      const angle = from + (sweep * step) / steps
      return { x: tip.x + far * Math.cos(angle), y: tip.y + far * Math.sin(angle) }
    })
    return placeOf([cutToRect([tip, ...outside], area)], measured, area)
  })
}

// --- For all three -------------------------------------------------------------------------------

export function playfulPlaces(arrangement: Playful, spacing: Spacing, canvas: Size): Place[] {
  const measured = measure(spacing, canvas)
  switch (arrangement.direction) {
    case 'centre':
      return centrePlaces(arrangement, measured)
    case 'slanted':
      return slantedPlaces(arrangement, canvas, measured)
    case 'wheel':
      return wheelPlaces(arrangement, canvas, measured)
  }
}

/** So far from the end of a line its handle lies, as a fraction of the height of the row, at most. */
const MAX_INSET = 0.25

/** The middle of every handle. `inset` is how far the handles of tilted lines are from the ends of their line. */
export function playfulHandles(
  arrangement: Playful,
  spacing: Spacing,
  canvas: Size,
  inset: number,
): { handle: Handle; at: Point }[] {
  const measured = measure(spacing, canvas)
  const { center, area } = measured
  switch (arrangement.direction) {
    case 'centre': {
      const side = arrangement.shape === 'heart' ? HEART_SIDE : 1
      return [{ handle: { kind: 'size' }, at: { x: center.x + halves(arrangement, measured).x * side, y: center.y } }]
    }
    case 'slanted':
      return parts(area.y, area.height, arrangement.rows.length, measured.gap).flatMap(({ start, length }, row) => {
        const share = Math.min(inset / length, MAX_INSET)
        return arrangement.rows[row]!.flatMap(({ top, bottom }, line) =>
          (['top', 'bottom'] as const).map((end) => {
            const down = end === 'top' ? share : 1 - share
            return {
              handle: { kind: 'end' as const, row, line, end },
              at: { x: (top + (bottom - top) * down) * canvas.width, y: start + length * down },
            }
          }),
        )
      })
    case 'wheel':
      return [{ handle: { kind: 'point' }, at: { x: arrangement.x * canvas.width, y: arrangement.y * canvas.height } }]
  }
}

/** Moves a handle to a point, as far as the limits allow. `inset` has to be the same as in `playfulHandles`. */
export function moveHandle(
  arrangement: Playful,
  spacing: Spacing,
  canvas: Size,
  handle: Handle,
  to: Point,
  inset: number,
): Playful {
  const measured = measure(spacing, canvas)
  const { shortSide, center, area } = measured
  if (arrangement.direction === 'centre' && handle.kind === 'size') {
    const { shape } = arrangement
    const half = to.x - center.x
    const { min, max } = SIZES[shape]
    const isDiamond = shape === 'diamond'
    const wish = isDiamond ? half / center.x : (2 * half) / (shape === 'heart' ? HEART_SIDE : 1) / shortSide
    // Not more than what can be seen, otherwise the way back would begin with nothing happening.
    const largest = isDiamond
      ? Math.max(area.width / canvas.width, area.height / canvas.height)
      : (2 * halves({ ...arrangement, size: max }, measured).x) / shortSide
    const size = clamp(wish, min, Math.min(max, largest))
    return Math.abs(size - arrangement.size) < 1e-9 ? arrangement : { ...arrangement, size }
  }
  if (arrangement.direction === 'wheel' && handle.kind === 'point') {
    const { min, max } = WHEEL_RANGE
    const [x, y] = [clamp(to.x / canvas.width, min, max), clamp(to.y / canvas.height, min, max)]
    return x === arrangement.x && y === arrangement.y ? arrangement : { ...arrangement, x, y }
  }
  if (arrangement.direction === 'slanted' && handle.kind === 'end') {
    const { row, line, end } = handle
    const lines = arrangement.rows[row]
    const old = lines?.[line]
    if (!lines || !old) return arrangement
    const height = parts(area.y, area.height, arrangement.rows.length, measured.gap)[row]!.length
    const share = Math.min(inset / height, MAX_INSET)
    const other = end === 'top' ? old.bottom : old.top
    // The handle is not quite at the end of the line, so the end has to move a little further.
    const wish = (to.x / canvas.width - other * share) / (1 - share)
    const before = (lines[line - 1]?.[end] ?? 0) + MIN_STRIPE
    const after = (lines[line + 1]?.[end] ?? 1) - MIN_STRIPE
    const position = clamp(wish, before, after)
    if (Math.abs(position - old[end]) < 1e-9) return arrangement
    const moved = lines.map((one, index) => (index === line ? { ...one, [end]: position } : one))
    return { ...arrangement, rows: arrangement.rows.map((one, index) => (index === row ? moved : one)) }
  }
  return arrangement
}
