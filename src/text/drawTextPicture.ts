import { LONG_SIDE, type Rect } from '../model/canvas'
import { drawText, type TextContent } from '../model/text'
import { cssFont, loadFont } from './fonts'

/**
 * A text with its label as pixels, as large as `area`. This runs on the page, because only the page is
 * sure to have the fonts.
 */
export async function drawTextPicture(content: TextContent, frame: Rect, area: Rect): Promise<HTMLCanvasElement> {
  await loadFont(content.font, content.text)
  // A text that is much larger than the collage does not need all its pixels.
  const scale = Math.min(1, (1.5 * LONG_SIDE) / Math.max(area.width, area.height))
  // Not an OffscreenCanvas: that does not know the language of the page, which decides about the font for
  // letters that the chosen one does not have.
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(area.width * scale)
  canvas.height = Math.ceil(area.height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas available')
  context.scale(canvas.width / area.width, canvas.height / area.height)
  context.translate(-area.x, -area.y)
  const { fontSize, label, lines } = drawText(content, frame)
  if (label) {
    context.fillStyle = label.color
    context.beginPath()
    context.roundRect(frame.x, frame.y, frame.width, frame.height, label.radius)
    context.fill()
  }
  context.font = cssFont(content.font, fontSize)
  context.textRendering = 'geometricPrecision'
  context.fillStyle = content.color
  context.textAlign = content.align
  for (const { text, x, y, direction } of lines) {
    context.direction = direction
    context.fillText(text, x, y)
  }
  return canvas
}
