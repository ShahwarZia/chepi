import type { Rect, Size } from './canvas'

/**
 * One row (or column) of a grid. `size` is its share of the space between the lines, and `cells`
 * are the shares of the photos inside it. Only the proportions count, not the sum.
 */
export type Band = { size: number; cells: number[] }

/** Rows that contain columns, or columns that contain rows. */
export type Grid = { direction: 'rows' | 'columns'; bands: Band[] }

/** `gap` and `edge` are fractions of the short side of the canvas. */
export type GridSpacing = { gap: number; edge: number }

/** No slot gets smaller than this fraction of the short side of the canvas. */
export const MIN_SLOT = 0.15

export type Span = { start: number; length: number }

export function slotCount(grid: Grid): number {
  return grid.bands.reduce((sum, band) => sum + band.cells.length, 0)
}

/**
 * Shares out `space`, but gives nobody less than `min`. Wider lines or another shape can make a
 * small slot too small. The larger ones then give up some space, and `shares` stay as they are.
 */
function shareOut(space: number, shares: number[], min: number): number[] {
  // Only if the lines leave too little room for all, which the limits of the style prevent
  const smallest = Math.min(min, space / shares.length)
  const fixed = new Set<number>()
  for (;;) {
    const free = shares.filter((_, index) => !fixed.has(index)).reduce((sum, share) => sum + share, 0)
    const left = space - smallest * fixed.size
    const lengths = shares.map((share, index) => (fixed.has(index) ? smallest : (left * share) / free))
    const tooSmall = lengths.findIndex((length, index) => !fixed.has(index) && length < smallest - 1e-9)
    if (tooSmall === -1) return lengths
    fixed.add(tooSmall)
  }
}

export function divide(length: number, edge: number, gap: number, shares: number[], min: number): Span[] {
  const space = length - 2 * edge - gap * (shares.length - 1)
  let start = edge
  return shareOut(space, shares, min).map((share) => {
    const span = { start, length: share }
    start += span.length + gap
    return span
  })
}

/** The sizes of a grid in the units of `canvas`. "Along" is the direction the bands follow. */
export function measureGrid(grid: Grid, spacing: GridSpacing, canvas: Size) {
  const shortSide = Math.min(canvas.width, canvas.height)
  const inRows = grid.direction === 'rows'
  const edge = spacing.edge * shortSide
  const gap = spacing.gap * shortSide
  const min = MIN_SLOT * shortSide
  const across = inRows ? canvas.width : canvas.height
  const along = inRows ? canvas.height : canvas.width
  return {
    inRows,
    edge,
    gap,
    min,
    across,
    along,
    bands: divide(
      along,
      edge,
      gap,
      grid.bands.map((band) => band.size),
      min,
    ),
    cells: grid.bands.map((band) => divide(across, edge, gap, band.cells, min)),
  }
}

/** The place of every photo, row by row (or column by column), in the units of `canvas`. */
export function slotRects(grid: Grid, spacing: GridSpacing, canvas: Size): Rect[] {
  const { inRows, bands, cells } = measureGrid(grid, spacing, canvas)
  return bands.flatMap((band, index) =>
    cells[index]!.map((cell) =>
      inRows
        ? { x: cell.start, y: band.start, width: cell.length, height: band.length }
        : { x: band.start, y: cell.start, width: band.length, height: cell.length },
    ),
  )
}
