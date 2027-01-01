import type { Rect, Size } from './canvas'
import { lightness } from './patterns'

// The names are stored in saved collages. Never rename or remove one.
export const FONT_IDS = ['hanken', 'caveat', 'dmSerif', 'lobster', 'rubikMono', 'specialElite'] as const
export type FontId = (typeof FONT_IDS)[number]
export type Align = 'left' | 'center' | 'right'

export type TextStyle = { font: FontId; color: string; align: Align; label: boolean }

/** What the browser measures, in multiples of the font size. The same for every line. */
export type TextMeasure = { width: number; ascent: number; descent: number }

/** A text on the collage. It lies among the stickers, in the same order. */
export type TextContent = TextStyle & TextMeasure & { kind: 'text'; text: string }

const DARK = '#1f1d19'
const LIGHT = '#ffffff'
export const START_TEXT: TextStyle = { font: 'hanken', color: DARK, align: 'center', label: true }

/** In multiples of the font size. The space is there without a label too, so that nothing jumps. */
const PADDING = { x: 0.4, y: 0.16 }
const RADIUS = 0.25
/** Every line is at least so high. Only letters that reach further, for example in Urdu, need more. */
export const MIN_ASCENT = 0.97
export const MIN_DESCENT = 0.3

/** As a fraction of the short side of the canvas */
const START_SIZE = 0.085
/** A new text fills at most so much of the canvas. */
const MAX_SHARE = 0.9

/** Spaces and empty lines around a text only make its label too large. */
export function cleanText(text: string): string {
  return text.replace(/^(\s*\n)+/, '').trimEnd()
}

/** SVG makes one space out of several, unless they are spaces that hold words together. */
export function textLines(text: string): string[] {
  return text.split('\n').map((line) => line.trimEnd().replace(/^\s|\s(?=\s)|\t/g, '\u00a0'))
}

/** The size in multiples of the font size */
function sizeInFonts({ text, width, ascent, descent }: TextContent): Size {
  return { width: width + 2 * PADDING.x, height: textLines(text).length * (ascent + descent) + 2 * PADDING.y }
}

/** `size` is the font size as a fraction of the short side of the canvas. */
export function textSize(content: TextContent, size: number, canvas: Size): Size {
  const font = size * Math.min(canvas.width, canvas.height)
  const { width, height } = sizeInFonts(content)
  return { width: width * font, height: height * font }
}

/** The size of a new text, which has to fit on the canvas. */
export function startSize(content: TextContent, canvas: Size): number {
  const { width, height } = textSize(content, 1, canvas)
  return Math.min(START_SIZE, (canvas.width * MAX_SHARE) / width, (canvas.height * MAX_SHARE) / height)
}

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u

/** The first letter decides. Nothing if there is none, for example in a line with only numbers. */
function directionOf(line: string): 'ltr' | 'rtl' | null {
  const letter = line.match(/\p{L}/u)?.[0]
  return letter === undefined ? null : RTL.test(letter) ? 'rtl' : 'ltr'
}

/** The colour of the label: white behind dark text, black behind light text. */
export function labelColor(color: string): string {
  const contrast = (other: string) => {
    const [dark = 0, light = 0] = [lightness(color), lightness(other)].sort((a, b) => a - b)
    return (light + 0.05) / (dark + 0.05)
  }
  return contrast(LIGHT) >= contrast(DARK) ? LIGHT : DARK
}

export type TextDrawing = {
  fontSize: number
  label: { color: string; radius: number } | null
  /** `x` is the left edge, the middle or the right edge of the line, `y` its baseline. */
  lines: { text: string; x: number; y: number; direction: 'ltr' | 'rtl' }[]
}

/**
 * Everything that has to be drawn inside `frame`, for the screen and the saved picture. The font Rubik Mono
 * One has Ä and À mixed up. Its small letters look the same as the large ones, and there both are right.
 */
export function drawText(content: TextContent, frame: Rect): TextDrawing {
  const { text, align, ascent, descent } = content
  const fontSize = frame.height / sizeInFonts(content).height
  const padding = PADDING.x * fontSize
  const x = { left: frame.x + padding, center: frame.x + frame.width / 2, right: frame.x + frame.width - padding }[align]
  const top = frame.y + (PADDING.y + ascent) * fontSize
  return {
    fontSize,
    label: content.label ? { color: labelColor(content.color), radius: RADIUS * fontSize } : null,
    lines: textLines(text).map((line, index) => ({
      text: content.font === 'rubikMono' ? line.replace(/[ÄÀ]/g, (letter) => letter.toLowerCase()) : line,
      x,
      y: top + index * (ascent + descent) * fontSize,
      direction: directionOf(line) ?? directionOf(text) ?? 'ltr',
    })),
  }
}
