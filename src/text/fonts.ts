import '@fontsource/caveat/latin-700.css'
import '@fontsource/dm-serif-display/latin-400.css'
import '@fontsource/lobster/latin-400.css'
import '@fontsource/rubik-mono-one/latin-400.css'
import '@fontsource/special-elite/latin-400.css'
import { type FontId, MIN_ASCENT, MIN_DESCENT, type TextContent, textLines, type TextMeasure } from '../model/text'

/**
 * Letters that a font does not have come from the phone. The fonts for Urdu and Arabic have names here (for
 * iOS, Android and Linux). Otherwise browsers choose one themselves, and not always the same one for the
 * screen and for the saved picture.
 */
const FALLBACK = "system-ui, 'Geeza Pro', 'Noto Naskh Arabic', 'FreeSerif', sans-serif"

export const FONTS: Record<FontId, { family: string; weight: number }> = {
  hanken: { family: `'Hanken Grotesk Variable', ${FALLBACK}`, weight: 500 },
  caveat: { family: `'Caveat', ${FALLBACK}`, weight: 700 },
  dmSerif: { family: `'DM Serif Display', ${FALLBACK}`, weight: 400 },
  lobster: { family: `'Lobster', ${FALLBACK}`, weight: 400 },
  rubikMono: { family: `'Rubik Mono One', ${FALLBACK}`, weight: 400 },
  specialElite: { family: `'Special Elite', ${FALLBACK}`, weight: 400 },
}

export function cssFont(font: FontId, size: number): string {
  const { family, weight } = FONTS[font]
  return `${weight} ${size}px ${family}`
}

/** Waits until the font is there. It is a file of the app, so this is quick and works offline. */
export async function loadFont(font: FontId, text: string): Promise<void> {
  // Without the font, the text appears in the font of the phone.
  await document.fonts.load(cssFont(font, 16), text || 'a').catch(() => undefined)
}

/** Rare letters such as ğ are in a file of their own, which is only loaded when they are needed. */
export function isFontLoaded(font: FontId, text: string): boolean {
  return document.fonts.check(cssFont(font, 16), text)
}

const MEASURED_SIZE = 200
let context: CanvasRenderingContext2D | null = null

/** Only right after `loadFont`. */
export function measureText({ font, text }: Pick<TextContent, 'font' | 'text'>): TextMeasure {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) throw new Error('No canvas available')
  context.font = cssFont(font, MEASURED_SIZE)
  context.textRendering = 'geometricPrecision'
  const result: TextMeasure = { width: 0, ascent: MIN_ASCENT, descent: MIN_DESCENT }
  for (const line of textLines(text)) {
    const { width, actualBoundingBoxAscent, actualBoundingBoxDescent } = context.measureText(line)
    result.width = Math.max(result.width, width / MEASURED_SIZE)
    result.ascent = Math.max(result.ascent, actualBoundingBoxAscent / MEASURED_SIZE)
    result.descent = Math.max(result.descent, actualBoundingBoxDescent / MEASURED_SIZE)
  }
  return result
}
