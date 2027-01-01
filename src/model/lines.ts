import type { Size } from './canvas'
import { type Grid, type GridSpacing, measureGrid } from './grid'

/**
 * A line between two bands, or between two photos inside one band. `index` is the part before the
 * line. In a grid of rows, "band" lines lie between the rows and reach across the full width.
 */
export type Line = { kind: 'band'; index: number } | { kind: 'cell'; band: number; index: number }

/** The middle of a line: where it is, and from where to where it reaches. */
export type Segment = { upright: boolean; position: number; start: number; length: number }

export function gridLines(grid: Grid, spacing: GridSpacing, canvas: Size): { line: Line; segment: Segment }[] {
  const { inRows, gap, bands, cells } = measureGrid(grid, spacing, canvas)
  const middle = (span: { start: number; length: number }) => span.start + span.length + gap / 2
  const across = inRows ? canvas.width : canvas.height
  return [
    ...bands.slice(0, -1).map((band, index) => ({
      line: { kind: 'band' as const, index },
      segment: { upright: !inRows, position: middle(band), start: 0, length: across },
    })),
    ...cells.flatMap((spans, band) =>
      spans.slice(0, -1).map((cell, index) => ({
        line: { kind: 'cell' as const, band, index },
        segment: {
          upright: inRows,
          position: middle(cell),
          start: bands[band]!.start,
          length: bands[band]!.length,
        },
      })),
    ),
  ]
}

/**
 * Moves one line to `position`. Only the two parts next to it change. Within `snapDistance` a line
 * inside a band jumps to the nearest line of a neighbouring band. The guide shows that.
 */
export function moveLine(
  grid: Grid,
  spacing: GridSpacing,
  canvas: Size,
  line: Line,
  position: number,
  snapDistance: number,
): { grid: Grid; guide: Segment | null } {
  const { inRows, gap, min, bands, cells } = measureGrid(grid, spacing, canvas)
  const spans = line.kind === 'band' ? bands : cells[line.band]
  const before = spans?.[line.index]
  const after = spans?.[line.index + 1]
  if (!spans || !before || !after) return { grid, guide: null }

  const nearest = before.start + min + gap / 2
  const farthest = after.start + after.length - min - gap / 2
  // Two parts that share less than twice the minimum have no room to move.
  if (nearest > farthest) return { grid, guide: null }
  let target = Math.min(Math.max(position, nearest), farthest)
  let guide: Segment | null = null

  if (line.kind === 'cell') {
    const candidates = [line.band - 1, line.band + 1].flatMap((band) =>
      (cells[band] ?? []).slice(0, -1).map((cell) => ({ band, position: cell.start + cell.length + gap / 2 })),
    )
    const [match] = candidates
      .filter((other) => other.position >= nearest && other.position <= farthest)
      .filter((other) => Math.abs(other.position - position) <= snapDistance)
      .sort((a, b) => Math.abs(a.position - position) - Math.abs(b.position - position))
    if (match) {
      target = match.position
      const first = bands[Math.min(line.band, match.band)]!
      const last = bands[Math.max(line.band, match.band)]!
      guide = {
        upright: inRows,
        position: target,
        start: first.start,
        length: last.start + last.length - first.start,
      }
    }
  }

  const length = target - gap / 2 - before.start
  if (Math.abs(length - before.length) < 1e-6) return { grid, guide }

  // The lengths themselves become the new shares, so all other parts keep their size exactly.
  const shares = spans.map((span) => span.length)
  shares[line.index] = length
  shares[line.index + 1] = before.length + after.length - length
  const total = shares.reduce((sum, share) => sum + share, 0)
  const fractions = shares.map((share) => share / total)
  const changed = grid.bands.map((band, index) => {
    if (line.kind === 'band') return { ...band, size: fractions[index]! }
    return index === line.band ? { ...band, cells: fractions } : band
  })
  return { grid: { ...grid, bands: changed }, guide }
}
