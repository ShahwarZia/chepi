import { canvasSize, type Shape, type Size } from './canvas'

// The names are stored in saved collages. Never rename or remove one.
export const PATTERNS = ['dots', 'stripes', 'checks', 'squared', 'scales', 'confetti', 'hearts', 'stars'] as const
export type Pattern = (typeof PATTERNS)[number]

/** The short side of every canvas in the units of the patterns. In the menu, one unit is one pixel. */
export const SHORT_SIDE = 732

export function patternArea(shape: Shape): Size {
  const { width, height } = canvasSize(shape)
  const scale = SHORT_SIDE / Math.min(width, height)
  return { width: width * scale, height: height * scale }
}

/** One path for the whole area. SVG and canvas understand the same text. */
export type PatternPath = { d: string; opacity: number; /** Null fills the path. */ lineWidth: number | null }

/** All positions from 0 to the end of a side, and one more so that nothing is missing there. */
function steps(length: number, tile: number): number[] {
  return Array.from({ length: Math.ceil(length / tile) + 1 }, (_, index) => index * tile)
}

/** Positions with even distances of about `tile`. One is exactly in the middle, the outer ones are `margin` from the ends. */
function evenly(length: number, tile: number, margin: number): number[] {
  const space = length - 2 * margin
  const count = 2 * Math.round(space / tile / 2)
  return Array.from({ length: count + 1 }, (_, index) => round(margin + (index * space) / count))
}

/** Checks of about 5. One lies exactly in the middle, and both ends start with a whole one. */
function checks(length: number): { starts: number[]; width: number } {
  const count = Math.round(length / 2 / 10 - 0.25)
  const tile = length / 2 / (count + 0.25)
  return { starts: Array.from({ length: 2 * count + 1 }, (_, index) => round(index * tile)), width: round(tile / 2) }
}

/** Repeats one drawing over the whole area. */
function repeat({ width, height }: Size, tile: number, draw: (x: number, y: number) => string): string {
  return steps(height, tile)
    .flatMap((y) => steps(width, tile).map((x) => draw(x, y)))
    .join('')
}

function circle(x: number, y: number, radius: number): string {
  return `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0z`
}

const round = (value: number) => Math.round(value * 1000) / 1000

function polygon(points: [x: number, y: number][]): string {
  return `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}z`
}

/** A small bar around a point, turned by an angle in degrees */
function bar(x: number, y: number, angle: number): string {
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
  const corners = [[-3.5, -1.25], [3.5, -1.25], [3.5, 1.25], [-3.5, 1.25]] as const
  return polygon(corners.map(([a, b]) => [x + a * cos - b * sin, y + a * sin + b * cos]))
}

/** The width of hearts and stars in the even pattern */
const SHAPE_SIZE = 10

/** `size` wide, with its middle at the point */
function star(x: number, y: number, size = SHAPE_SIZE): string {
  const outer = size / 2 / Math.sin((72 * Math.PI) / 180)
  return polygon(
    Array.from({ length: 10 }, (_, index) => {
      const radius = index % 2 === 0 ? outer : outer * 0.45
      const angle = (index * Math.PI) / 5
      return [x + radius * Math.sin(angle), y - radius * Math.cos(angle)]
    }),
  )
}

/** `size` wide, with its middle at the point */
function heart(x: number, y: number, size = SHAPE_SIZE): string {
  const s = (length: number) => round((length * size) / SHAPE_SIZE)
  const half = `a${s(2.6)} ${s(2.6)} 0 0 1`
  return (
    `M${round(x)} ${round(y + s(4.5))}c${s(-2)} ${s(-1.6)} ${s(-5)} ${s(-3.6)} ${s(-5)} ${s(-6.4)}` +
    `${half} ${s(5)} ${s(-1)}${half} ${s(5)} ${s(1)}c0 ${s(2.8)} ${s(-3)} ${s(4.8)} ${s(-5)} ${s(6.4)}z`
  )
}

/** The patterns that are made of single shapes. In a grid, these lie on the borders, see borderShapes.ts. */
export const SHAPE_DRAWINGS: Partial<Record<Pattern, (x: number, y: number, size?: number) => string>> = {
  hearts: heart,
  stars: star,
}

export const filled = (d: string, opacity = 1): PatternPath => ({ d, opacity, lineWidth: null })
const lines = (d: string, lineWidth: number): PatternPath => ({ d, opacity: 1, lineWidth })

const DRAWINGS: Record<Pattern, (area: Size) => PatternPath[]> = {
  dots: ({ width, height }) => {
    // The middle of a border of 2 percent, which every new collage has
    const margin = SHORT_SIDE * 0.01
    const columns = evenly(width, 18, margin)
    return [filled(evenly(height, 18, margin).flatMap((y) => columns.map((x) => circle(x, y, 3.5))).join(''))]
  },
  stripes: ({ width, height }) => {
    // At 45 degrees, a stripe of 8 and the space of 8 after it are this wide on a level line.
    const tile = 16 * Math.SQRT2
    // Longer than the area, so that the ends of the lines are never visible.
    const long = height + 20
    return [lines(steps(width + long, tile).map((x) => `M${round(x - long)} -10l${long} ${long}`).join(''), 8)]
  },
  checks: ({ width, height }) => {
    const columns = checks(width)
    const rows = checks(height)
    return [
      filled(columns.starts.map((x) => `M${x} 0h${columns.width}v${height}h-${columns.width}z`).join(''), 0.5),
      filled(rows.starts.map((y) => `M0 ${y}h${width}v${rows.width}h${-width}z`).join(''), 0.5),
    ]
  },
  squared: ({ width, height }) => [
    lines(
      steps(width, 14).map((x) => `M${x} 0v${height}`).join('') +
        steps(height, 14).map((y) => `M0 ${y}h${width}`).join(''),
      1.2,
    ),
  ],
  scales: ({ width, height }) => {
    // The point between two scales lies exactly in the middle of the area.
    const [left, top] = [((width / 2) % 22) - 22, ((height / 2) % 22) - 22]
    const scale = (x: number, y: number) => `M${round(left + x)} ${round(top + y)}a11 11 0 0 0 22 0`
    return [lines(repeat({ width: width + 22, height }, 22, (x, y) => scale(x, y) + scale(x - 11, y + 11)), 2)]
  },
  confetti: (area) => [
    filled(
      repeat(
        area,
        32,
        (x, y) => circle(x + 7, y + 8, 2) + circle(x + 23, y + 24, 2) + bar(x + 23, y + 7, 35) + bar(x + 8, y + 23, -50),
      ),
    ),
  ],
  hearts: (area) => [filled(repeat(area, 24, (x, y) => heart(x + 12, y + 12)))],
  stars: (area) => [filled(repeat(area, 24, (x, y) => star(x + 12, y + 12)))],
}

/** What has to be drawn on top of the colour, for the screen, the menu and the saved picture. */
export function patternPaths(pattern: Pattern, area: Size): PatternPath[] {
  return DRAWINGS[pattern](area)
}

const SECOND_COLORS: Record<string, string> = {
  '#ffffff': '#c7c4bc',
  '#f6efe2': '#a9bda0',
  '#b93a58': '#f2cfd0',
  '#2f4358': '#f6efe2',
}
/** White is hard to see on colours lighter than this. Blush is the lightest one that still gets white. */
const VERY_LIGHT = 0.75

/** How light a colour looks, from 0 to 1 */
export function lightness(color: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const share = Number.parseInt(color.slice(start, start + 2), 16) / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** The colour of the pattern on a background of this colour. */
export function secondColor(color: string): string {
  return SECOND_COLORS[color.toLowerCase()] ?? (lightness(color) > VERY_LIGHT ? '#c7c4bc' : '#ffffff')
}
