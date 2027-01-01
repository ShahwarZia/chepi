import type { Polaroids } from '../model/polaroids'
import type { Layout } from './grids'

/** Each frame: its centre in percent of the canvas, and its angle. The last one lies on top. */
function scatter(size: number, ...frames: [x: number, y: number, angle: number][]): Layout {
  const arrangement: Polaroids = {
    direction: 'free',
    frames: frames.map(([x, y, angle]) => ({ centerX: x / 100, centerY: y / 100, size, angle })),
    order: frames.map((_, index) => index),
  }
  // The ids are stored in saved collages. Never rename or reuse one.
  return { id: `polaroids-${frames.length}`, photos: frames.length, arrangement }
}

// No angle is within 4 degrees of straight, otherwise a small turn would straighten the frame.
export const POLAROID_LAYOUTS: readonly Layout[] = [
  scatter(0.78, [50, 50, -5]),
  scatter(0.55, [32, 30, -7], [67, 69, 6]),
  scatter(0.48, [29, 27, -7], [71, 38, 6], [38, 74, 5]),
  scatter(0.43, [27, 27, -6], [73, 25, 5], [26, 73, 6], [73, 74, -7]),
  scatter(0.4, [25, 23, -6], [75, 24, 7], [50, 50, -5], [25, 77, 6], [75, 76, -6]),
  scatter(0.38, [27, 20, -6], [73, 19, 5], [28, 50, 6], [72, 51, -7], [27, 81, -5], [74, 81, 6]),
  scatter(0.34, [30, 20, -6], [70, 19, 6], [19, 50, 5], [50, 51, -5], [81, 49, 7], [31, 81, 6], [70, 80, -6]),
  scatter(0.33, [19, 19, -6], [50, 18, 5], [81, 20, -5], [32, 50, 6], [68, 50, -7], [19, 81, 5], [50, 82, -5], [81, 80, 7]),
  scatter(0.32, [19, 19, -6], [50, 18, 5], [81, 19, -5], [18, 50, 6], [50, 50, -6], [82, 50, 5], [19, 81, -5], [50, 82, 6], [81, 81, -7]),
]
