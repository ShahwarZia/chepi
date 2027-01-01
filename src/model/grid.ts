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

type Span = { start: number; length: number }

export function slotCount(grid: Grid): number {
  return grid.bands.reduce((sum, band) => sum + band.cells.length, 0)
}

function divide(length: number, edge: number, gap: number, shares: number[]): Span[] {
  const space = length - 2 * edge - gap * (shares.length - 1)
  const total = shares.reduce((sum, share) => sum + share, 0)
  let start = edge
  return shares.map((share) => {
    const span = { start, length: (space * share) / total }
    start += span.length + gap
    return span
  })
}

/** The place of every photo, row by row (or column by column), in the units of `canvas`. */
export function slotRects(grid: Grid, spacing: GridSpacing, canvas: Size): Rect[] {
  const shortSide = Math.min(canvas.width, canvas.height)
  const edge = spacing.edge * shortSide
  const gap = spacing.gap * shortSide
  const inRows = grid.direction === 'rows'
  const across = inRows ? canvas.width : canvas.height
  const along = inRows ? canvas.height : canvas.width

  const bandSizes = grid.bands.map((band) => band.size)
  return divide(along, edge, gap, bandSizes).flatMap((band, index) =>
    divide(across, edge, gap, grid.bands[index]!.cells).map((cell) =>
      inRows
        ? { x: cell.start, y: band.start, width: cell.length, height: band.length }
        : { x: band.start, y: cell.start, width: band.length, height: cell.length },
    ),
  )
}
