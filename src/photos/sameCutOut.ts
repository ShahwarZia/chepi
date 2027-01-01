import { toBlob } from './toBlob'

/** Small enough that tiny differences disappear, large enough to tell two cut-outs apart. */
const SIDE = 32
/** From 0 to 255. The phone can write the same cut-out a little differently each time. */
const TOLERANCE = 6

async function pixels(picture: ArrayBuffer): Promise<number[]> {
  const bitmap = await createImageBitmap(toBlob(picture))
  const context = new OffscreenCanvas(SIDE, SIDE).getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('No canvas available')
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, SIDE, SIDE)
  bitmap.close()
  const { data } = context.getImageData(0, 0, SIDE, SIDE)
  // The colour of a transparent pixel says nothing, so each colour counts as much as it is visible.
  return Array.from(data, (value, index) => (index % 4 === 3 ? value : (value * data[index - (index % 4) + 3]!) / 255))
}

/** Whether two cut-outs of the same size show the same. The files do not have to be equal. */
export async function looksTheSame(a: ArrayBuffer, b: ArrayBuffer): Promise<boolean> {
  const [first, second] = await Promise.all([pixels(a), pixels(b)])
  return first.every((value, index) => Math.abs(value - second[index]!) <= TOLERANCE)
}
