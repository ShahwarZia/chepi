import type { Rect } from './canvas'
import type { Point } from './placement'

/** A point that is no corner of its own, because it belongs to a curve or is rounded already, is `smooth`. */
export type Corner = Point & { smooth?: true }

/** One or more closed lines, clockwise on the screen. A hole goes the other way. */
export type Outline = Corner[][]

/** Two points closer than this, in units of the canvas, are the same. */
const TINY = 1e-6
/** Curves are made of straight pieces that turn by at most this angle, in radians. */
export const CURVE_STEP = Math.PI / 90

export function corners({ x, y, width, height }: Rect): Corner[] {
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ]
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
const between = (a: Point, b: Point, share: number): Point => ({
  x: a.x + (b.x - a.x) * share,
  y: a.y + (b.y - a.y) * share,
})

/** Positive if the line from a over b to c turns clockwise on the screen. */
function turnAt(a: Point, b: Point, c: Point): number {
  const [x1, y1, x2, y2] = [b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y]
  return Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2)
}

/** Positive for a clockwise line. */
function signedArea(line: Point[]): number {
  return line.reduce((sum, { x, y }, index) => {
    const next = line[(index + 1) % line.length]!
    return sum + (x * next.y - next.x * y) / 2
  }, 0)
}

/** Leaves out points that lie on each other and pieces that are too small to be seen. */
export function tidy(outline: Outline, smallest: number): Outline {
  return outline
    .map((line) => line.filter((point, index) => distance(point, line[(index + 1) % line.length]!) > TINY))
    .filter((line) => line.length > 2 && Math.abs(signedArea(line)) > smallest)
}

export function boxAround(outline: Outline): Rect | null {
  const points = outline.flat()
  if (points.length === 0) return null
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

export function isInside(outline: Outline, { x, y }: Point): boolean {
  let inside = false
  for (const line of outline) {
    line.forEach((a, index) => {
      const b = line[(index + 1) % line.length]!
      if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside
    })
  }
  return inside
}

const rounded = (value: number) => Math.round(value * 100) / 100

/** The same text works for SVG and for a canvas. An empty outline still gives a path, which shows nothing. */
export function pathOf(outline: Outline): string {
  if (outline.length === 0) return 'M0 0z'
  return outline.map((line) => `M${line.map(({ x, y }) => `${rounded(x)} ${rounded(y)}`).join('L')}z`).join('')
}

// --- Cutting ------------------------------------------------------------------------------------

/** Keeps the part of a line around an area that lies in the rectangle. */
export function cutToRect(line: Corner[], { x, y, width, height }: Rect): Corner[] {
  const sides: ((point: Point) => number)[] = [
    (point) => point.x - x,
    (point) => x + width - point.x,
    (point) => point.y - y,
    (point) => y + height - point.y,
  ]
  return sides.reduce((points: Corner[], depth) => {
    return points.flatMap((point, index) => {
      const next = points[(index + 1) % points.length]!
      const [here, there] = [depth(point), depth(next)]
      const crossing = here >= 0 !== there >= 0 ? [between(point, next, here / (here - there))] : []
      return here >= 0 ? [point, ...crossing] : crossing
    })
  }, line)
}

/** The part of a piece of a line that lies in the rectangle, from 0 to 1. */
function insideRect(a: Point, b: Point, { x, y, width, height }: Rect): [number, number] | null {
  let [start, end] = [0, 1]
  const limits = [
    [a.x - b.x, a.x - x],
    [b.x - a.x, x + width - a.x],
    [a.y - b.y, a.y - y],
    [b.y - a.y, y + height - a.y],
  ] as const
  for (const [way, room] of limits) {
    if (way === 0) {
      if (room < 0) return null
    } else if (way < 0) start = Math.max(start, room / way)
    else end = Math.min(end, room / way)
  }
  return (end - start) * distance(a, b) > TINY ? [start, end] : null
}

/** How far a point on the edge of the rectangle is from its first corner, clockwise. */
function alongEdge({ x, y }: Point, rect: Rect): number {
  const { width, height } = rect
  const [left, top] = [x - rect.x, y - rect.y]
  const sides = [
    { off: Math.abs(top), at: left },
    { off: Math.abs(width - left), at: width + top },
    { off: Math.abs(height - top), at: width + height + width - left },
    { off: Math.abs(left), at: 2 * width + height + height - top },
  ]
  return sides.reduce((best, side) => (side.off < best.off ? side : best)).at
}

/** The rectangle without the area inside `shape`, a clockwise line. Can be several parts, or have a hole. */
export function cutOut(rect: Rect, shape: Point[]): Outline {
  /** The parts of the shape inside the rectangle, each from where it comes in to where it leaves. */
  const parts: Corner[][] = []
  let open = false
  let beginsInside = false
  shape.forEach((a, index) => {
    const b = shape[(index + 1) % shape.length]!
    const range = insideRect(a, b, rect)
    if (!range) {
      open = false
      return
    }
    const [start, end] = range
    if (!open || start > 0) parts.push([{ ...between(a, b, start) }])
    if (index === 0 && start === 0) beginsInside = true
    parts.at(-1)!.push({ ...between(a, b, end) })
    open = end === 1
  })
  const last = parts.at(-1)
  if (!last) return isInside([shape], { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }) ? [] : [corners(rect)]
  if (open && beginsInside) {
    if (parts.length === 1) return [corners(rect), last.slice(1).reverse().map((point) => ({ ...point, smooth: true as const }))]
    parts[0] = [...last, ...parts[0]!.slice(1)]
    parts.pop()
  }

  // Follows the edge of the rectangle until the shape comes, and then the shape backwards.
  const around = 2 * (rect.width + rect.height)
  const way = (from: number, to: number) => (((to - from) % around) + around) % around
  const edge = corners(rect).map((point) => ({ point, at: alongEdge(point, rect) % around }))
  const places = parts.map((part) => ({
    part,
    start: alongEdge(part[0]!, rect),
    end: alongEdge(part.at(-1)!, rect),
  }))
  const left = new Set(places)
  const outline: Outline = []
  for (const first of places) {
    if (!left.has(first)) continue
    const line: Corner[] = []
    let current = first
    do {
      const { start } = current
      const next = [...left].reduce((a, b) => (way(start, b.end) < way(start, a.end) ? b : a))
      const until = way(start, next.end)
      const passed = edge.filter(({ at }) => way(start, at) > 0 && way(start, at) < until)
      line.push(...passed.sort((a, b) => way(start, a.at) - way(start, b.at)).map(({ point }) => point))
      const back = [...next.part].reverse()
      line.push(...back.map((point, index) => (index > 0 && index < back.length - 1 ? { ...point, smooth: true as const } : point)))
      left.delete(next)
      current = next
    } while (current !== first && left.size > 0)
    outline.push(line)
  }
  return outline
}

// --- Distance and round corners -----------------------------------------------------------------

/** Moves an open line outwards, to the left of its direction. Its corners stay pointed. */
export function moveOut(line: Point[], by: number): Point[] {
  const normals = line.slice(1).map((point, index) => {
    const before = line[index]!
    const length = distance(before, point)
    return { x: (point.y - before.y) / length, y: (before.x - point.x) / length }
  })
  return line.map((point, index) => {
    const a = normals[index - 1] ?? normals[index]!
    const b = normals[index] ?? a
    const share = by / (1 + a.x * b.x + a.y * b.y)
    return { x: point.x + (a.x + b.x) * share, y: point.y + (a.y + b.y) * share }
  })
}

/** Takes a piece of the length `by` from the start of a line. */
function trim(side: Point[], by: number): { side: Point[]; at: Point; direction: Point } {
  let left = by
  for (let index = 0; index < side.length - 1; index++) {
    const [a, b] = [side[index]!, side[index + 1]!]
    const length = distance(a, b)
    if (length >= left || index === side.length - 2) {
      const at = between(a, b, Math.min(1, left / length))
      const rest = side.slice(index + 1)
      const isSame = rest.length > 1 && distance(at, b) < TINY
      return { side: [at, ...(isSame ? rest.slice(1) : rest)], at, direction: { x: (b.x - a.x) / length, y: (b.y - a.y) / length } }
    }
    left -= length
  }
  return { side, at: side[0]!, direction: { x: 0, y: 0 } }
}

const lengthOf = (side: Point[]) => side.slice(1).reduce((sum, point, index) => sum + distance(side[index]!, point), 0)

/** Rounds the corners that point outwards. Where a side is too short, the radius is smaller. */
export function roundCorners(line: Corner[], radius: number): Corner[] {
  const count = line.length
  const turns = line.map((point, index) =>
    point.smooth ? 0 : turnAt(line[(index + count - 1) % count]!, point, line[(index + 1) % count]!),
  )
  // A turn around completely would be no corner but a mistake.
  const found = turns.flatMap((turn, index) => (turn > CURVE_STEP * 2 && turn < Math.PI - 1e-3 ? [index] : []))
  if (radius <= 0 || found.length === 0) return line
  /** From each corner to the next */
  const sides = found.map((from, index) => {
    const to = found[(index + 1) % found.length]!
    const steps = (to - from + count) % count || count
    return Array.from({ length: steps + 1 }, (_, step) => line[(from + step) % count]!)
  })
  const lengths = sides.map(lengthOf)
  const cuts = found.map((corner, index) => {
    const before = lengths[(index + found.length - 1) % found.length]!
    return Math.min(radius * Math.tan(turns[corner]! / 2), before / 2, lengths[index]! / 2)
  })
  return sides.flatMap((side, index) => {
    const next = (index + 1) % sides.length
    const start = trim(side, cuts[index]!)
    const end = trim([...start.side].reverse(), cuts[next]!)
    const after = trim(sides[next]!, cuts[next]!)
    return [...end.side.reverse().slice(0, -1), ...arc(end.at, { x: -end.direction.x, y: -end.direction.y }, after.at, after.direction)].map(
      ({ x, y }) => ({ x, y, smooth: true as const }),
    )
  })
}

/** A curve that leaves `a` and reaches `b` in these directions. Between straight sides it is a part of a circle. */
function arc(a: Point, leaving: Point, b: Point, reaching: Point): Point[] {
  const angle = Math.atan2(leaving.x * reaching.y - leaving.y * reaching.x, leaving.x * reaching.x + leaving.y * reaching.y)
  const handle = (distance(a, b) * (2 / 3)) / (1 + Math.cos(angle / 2))
  const [c, d] = [
    { x: a.x + leaving.x * handle, y: a.y + leaving.y * handle },
    { x: b.x - reaching.x * handle, y: b.y - reaching.y * handle },
  ]
  return bezier(a, c, d, b, Math.max(1, Math.ceil(Math.abs(angle) / CURVE_STEP)))
}

export function bezier(a: Point, c: Point, d: Point, b: Point, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, step) => {
    const t = step / steps
    const s = 1 - t
    const mix = (axis: 'x' | 'y') =>
      s ** 3 * a[axis] + 3 * s * s * t * c[axis] + 3 * s * t * t * d[axis] + t ** 3 * b[axis]
    return { x: mix('x'), y: mix('y') }
  })
}

// --- Something in the middle of a place -----------------------------------------------------------

function distanceToLine(point: Point, a: Point, b: Point): number {
  const [x, y] = [b.x - a.x, b.y - a.y]
  if (x === 0 && y === 0) return distance(point, a)
  const share = ((point.x - a.x) * x + (point.y - a.y) * y) / (x * x + y * y)
  return distance(point, between(a, b, Math.min(Math.max(share, 0), 1)))
}

/** How much room there is around a point. Negative outside. */
function roomAt(outline: Outline, point: Point): number {
  let nearest = Infinity
  for (const line of outline) {
    line.forEach((a, index) => (nearest = Math.min(nearest, distanceToLine(point, a, line[(index + 1) % line.length]!))))
  }
  return isInside(outline, point) ? nearest : -nearest
}

/** A point for a sign that needs `room` around it: the centre of the area, or else where the most room is. */
export function signPoint(outline: Outline, room: number): Point {
  const box = boxAround(outline)
  if (!box) return { x: 0, y: 0 }
  let [area, x, y] = [0, 0, 0]
  for (const line of outline) {
    line.forEach((a, index) => {
      const b = line[(index + 1) % line.length]!
      const part = a.x * b.y - b.x * a.y
      area += part * 3
      x += (a.x + b.x) * part
      y += (a.y + b.y) * part
    })
  }
  const center = { x: x / area, y: y / area }
  if (roomAt(outline, center) >= room) return center
  const COUNT = 16
  let best = { point: center, room: -Infinity }
  const look = (point: Point) => {
    const found = roomAt(outline, point)
    if (found > best.room + TINY) best = { point, room: found }
  }
  for (let row = 1; row < COUNT; row++) {
    for (let column = 1; column < COUNT; column++) {
      look({ x: box.x + (box.width * column) / COUNT, y: box.y + (box.height * row) / COUNT })
    }
  }
  for (let step = Math.max(box.width, box.height) / COUNT; step > room / 50; step /= 2) {
    const { x, y } = best.point
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) look({ x: x + dx * step, y: y + dy * step })
  }
  return best.point
}
