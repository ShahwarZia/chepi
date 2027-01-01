/** The sliders go from 0 to these fractions of the short side. All layouts still fit then. */
export const MAX_SPACING = 0.06
export const MAX_CORNERS = 0.1

/** The ready-made colours. They are stored in the collages, so they are no CSS variables. */
export const COLORS = [
  { name: 'colors.white', value: '#ffffff' },
  { name: 'colors.cream', value: '#f6efe2' },
  { name: 'colors.warmGrey', value: '#c7c4bc' },
  { name: 'colors.black', value: '#1f1d19' },
  { name: 'colors.blush', value: '#f2cfd0' },
  { name: 'colors.kiteRed', value: '#b93a58' },
  { name: 'colors.sage', value: '#a9bda0' },
  { name: 'colors.nightBlue', value: '#2f4358' },
] as const

/** What a slider or the colour picker is set to. */
export function valueOf(event: Event): string {
  return event.target instanceof HTMLInputElement ? event.target.value : ''
}
