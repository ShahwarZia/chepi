import type { CentreShape, SlantedLine } from '../model/playful'
import type { Layout } from './grids'

// The ids are stored in saved collages. Never rename or reuse one.

const START_SIZES: Record<CentreShape, number> = { diamond: 0.62, circle: 0.53, heart: 0.53 }

const CENTRES = [[1], [1, 1], [2, 2], [2, 2, 2], [3, 2, 3]].flatMap((rows) =>
  (['diamond', 'circle', 'heart'] as const).map((shape): Layout => {
    const photos = 1 + rows.reduce((sum, count) => sum + count, 0)
    const arrangement = { direction: 'centre' as const, shape, size: START_SIZES[shape], rows }
    return { id: `centre-${shape}-${photos}`, photos, arrangement }
  }),
)

/** The upper end of a line lies this far to the right, the lower end as far to the left. */
const LEAN = 0.09

function tilted(stripes: number, row: number): SlantedLine[] {
  // Every second row leans the other way.
  const lean = row % 2 ? -LEAN : LEAN
  return Array.from({ length: stripes - 1 }, (_, index) => {
    const middle = (index + 1) / stripes
    return { top: middle + lean, bottom: middle - lean }
  })
}

const SLANTED = [[2], [3], [4], [5], [3, 3], [4, 3], [4, 4], [3, 3, 3]].map((rows): Layout => {
  const photos = rows.reduce((sum, count) => sum + count, 0)
  return { id: `slanted-${photos}`, photos, arrangement: { direction: 'slanted', rows: rows.map(tilted) } }
})

const WHEELS = [3, 4, 5, 6, 7].map(
  (photos): Layout => ({
    id: `wheel-${photos}`,
    photos,
    arrangement: { direction: 'wheel', x: 0.5, y: 0.46, slices: photos },
  }),
)

export const PLAYFUL_LAYOUTS: readonly Layout[] = [...CENTRES, ...SLANTED, ...WHEELS]
