/** Line icons on a 24 x 24 grid, from docs/design.html. */
export const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="M16 5l4 4-4 4"/><path d="M20 9H10a5 5 0 0 0 0 10h3"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 16l5-5 4 4 3-3 6 5"/><circle cx="15.5" cy="9" r="1.3"/>',
  layout: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 11.5h17M14 3.5v8M9.5 11.5v9"/>',
  shape: '<rect x="3" y="3" width="11" height="18" rx="2"/><path d="M17 8h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>',
  style: '<path d="M4 7h7M17 7h3M4 17h3M13 17h7"/><circle cx="14" cy="7" r="3"/><circle cx="10" cy="17" r="3"/>',
  turn: '<path d="M5 12a7 7 0 1 0 2.5-5.4L5 9"/><path d="M5 4v5h5"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  remove: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
} as const

export type IconName = keyof typeof ICONS
