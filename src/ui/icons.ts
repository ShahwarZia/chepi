/** Line icons on a 24 x 24 grid, from docs/design.html and docs/design-v2.png. */
export const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="M16 5l4 4-4 4"/><path d="M20 9H10a5 5 0 0 0 0 10h3"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 16l5-5 4 4 3-3 6 5"/><circle cx="15.5" cy="9" r="1.3"/>',
  share: '<path d="M12 14V3M8 6.5L12 3l4 3.5"/><path d="M9 9.5H7A1.5 1.5 0 0 0 5.5 11v8A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17 9.5h-2"/>',
  layout: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 11.5h17M14 3.5v8M9.5 11.5v9"/>',
  turn: '<path d="M5 12a7 7 0 1 0 2.5-5.4L5 9"/><path d="M5 4v5h5"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  remove: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  copy: '<path d="M15.5 5.5v-1a1 1 0 0 0-1-1h-10a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/><rect x="9" y="9" width="11.5" height="11.5" rx="1"/>',
  pencil: '<path d="M4 20l1-4.5L16.5 4a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
  alignLeft: '<path d="M5 7h14M5 12h9M5 17h12"/>',
  alignCenter: '<path d="M5 7h14M7.5 12h9M6 17h12"/>',
  alignRight: '<path d="M5 7h14M10 12h9M7 17h12"/>',
} as const

export type IconName = keyof typeof ICONS
