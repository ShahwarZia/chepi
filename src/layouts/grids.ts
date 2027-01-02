import type { Arrangement } from '../model/collage'
import type { Band, Grid } from '../model/grid'
import { PLAYFUL_LAYOUTS } from './playful'
import { POLAROID_LAYOUTS } from './polaroids'

export type Layout = { id: string; photos: number; arrangement: Arrangement }
type GridLayout = Layout & { arrangement: Grid }

function band(cells: number, size = 1): Band {
  return { size, cells: Array<number>(cells).fill(1) }
}

function layout(id: string, direction: Grid['direction'], ...bands: Band[]): GridLayout {
  return {
    id,
    photos: bands.reduce((sum, { cells }) => sum + cells.length, 0),
    arrangement: { direction, bands },
  }
}

// The ids are stored in saved collages. Never rename or reuse one.
export const GRIDS: readonly GridLayout[] = [
  layout('single', 'rows', band(1)),

  layout('side-by-side', 'rows', band(2)),
  layout('stacked', 'columns', band(2)),

  layout('columns-1-2', 'columns', band(1), band(2)),
  layout('rows-1-2', 'rows', band(1), band(2)),
  layout('three-in-a-row', 'rows', band(3)),
  layout('three-stacked', 'columns', band(3)),

  layout('rows-2-2', 'rows', band(2), band(2)),
  layout('rows-1-3', 'rows', band(1, 2), band(3)),
  layout('columns-1-3', 'columns', band(1, 2), band(3)),

  layout('rows-2-3', 'rows', band(2), band(3)),
  layout('columns-2-3', 'columns', band(2), band(3)),
  layout('rows-1-4', 'rows', band(1, 2), band(4)),

  layout('rows-2-2-2', 'rows', band(2), band(2), band(2)),
  layout('rows-3-3', 'rows', band(3), band(3)),
  layout('rows-1-2-3', 'rows', band(1, 1.4), band(2), band(3)),

  layout('rows-2-3-2', 'rows', band(2), band(3), band(2)),
  layout('columns-2-3-2', 'columns', band(2), band(3), band(2)),

  layout('rows-2-3-3', 'rows', band(2), band(3), band(3)),
  layout('columns-3-2-3', 'columns', band(3), band(2), band(3)),

  layout('rows-3-3-3', 'rows', band(3), band(3), band(3)),
  layout('rows-2-3-4', 'rows', band(2), band(3), band(4)),
]

export function layoutsFor(photos: number): Layout[] {
  return [...GRIDS, ...PLAYFUL_LAYOUTS, ...POLAROID_LAYOUTS].filter((layout) => layout.photos === photos)
}
