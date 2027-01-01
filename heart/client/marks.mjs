// Compact line controls and pictograms drawn in the colors of the actual tray.
const paths = {
  planter: 'M5 14h14l-2 7H7z M4 11h16v3H4z M12 11V8Q12 2 19 2Q19 8 12 8 M12 10Q12 4 5 4Q5 10 12 10',
  brain:
    'M6 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM22 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM22 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 6l4 4m-4 8 4-4m4-4 4-4m-4 8 4 4',
  gear: 'M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0M9 12a3 3 0 1 1 6 0 3 3 0 0 1-6 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  cliff: 'M2 7h10v14M3 12l5-5m-5 11 8-8m6-7v10m-3-3 3 3 3-3m-5 10h7',
  pause: 'M7 4v16M17 4v16',
  dodge: 'M9 4l-6 8 6 8M3 12h12m1-8h5v16h-5',
  guide: 'M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0M12 11v6m0-10v.3',
  correct: 'M5 20V9C5 5 10 5 10 5h9m-4-4 4 4-4 4M5 17c1-3 3-3 7-3h7m-4-4 4 4-4 4',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16m6-14v16',
  sound: 'M3 9h4l6-5v16l-6-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  silent: 'M3 9h4l6-5v16l-6-5H3z M16 9l6 6m0-6l-6 6',
  invite: 'M15 21v-2a6 5 0 00-12 0v2z M5 7a4 4 0 108 0 4 4 0 10-8 0 M16 10h6m-3-3v6',
  hint: 'M5 10a7 7 0 1114 0c0 3-3 4-3 7H8c0-3-3-4-3-7z M9 21h6',
  aim: 'M4 12a8 8 0 1016 0 8 8 0 10-16 0 M12 1v6m11 5h-6m-5 11v-6M1 12h6 M11 12h2',
  eye: 'M1.7 12Q12-3 22.3 12 12 27 1.7 12z M8.5 12a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0',
  camera: 'M3 8h4l2-3h6l2 3h4v12H3z M8.5 13a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0',
  build: 'M3 8l9-5 9 5v9l-9 5-9-5z M3 8l9 5 9-5m-9 5v9m-4-12 9-5',
  whistle: 'M3 14a6 6 0 1012 0l6-2V8H9a6 6 0 00-6 6z M7 14a2 2 0 104 0 2 2 0 10-4 0 M11 4V2m4 3 2-2',
  roam: 'M6 4v4c0 6 12 2 12 8v4m-4-4 4 4 4-4 M18 4v4c0 6-12 2-12 8v4m4-4-4 4-4-4',
  stay: 'M6 5h3v14H6z M15 5h3v14h-3z',
  reset: 'M4 10a8 8 0 118 10 M4 4v6h6',
  next: 'M3 12h18m-8-8 8 8-8 8',
  fit: 'M4 12l5 5L20 6',
  close: 'M5 5l14 14M5 19 19 5',
  add: 'M12 4v16M4 12h16',
  undo: 'M9 5l-6 6 6 6M3 11h11q6 0 6 6v2',
  rename: 'M14 5l5 5M4 20l5-1 12-12-5-5-12 12zM13 21h8',
  trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  flip: 'M12 3v18 M4 6l5-2v16l-5-2z M20 6l-5-2v16l5-2z',
  rotate: 'M20 11a8 8 0 10-2 6m2-12v6h-6',
  zoom: 'M3 10a7 7 0 1014 0 7 7 0 10-14 0m12 5 6 6M7 10h6m-3-3v6',
  out: 'M3 10a7 7 0 1014 0 7 7 0 10-14 0m12 5 6 6M7 10h6',
  save: 'M4 4h13l3 3v13H4z M8 4v5h7V4m-7 16v-6h8v6',
  shelf: 'M2 7l10-4 10 4-10 4z M2 12l10 4 10-4M2 17l10 4 10-4',
  back: 'M20 12H4m7-7-7 7 7 7',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 018 0v3',
  seat: 'M5 4v9h13v5H6q-3 0-3-3V4zm3 14v3m8-3v3',
  key: 'M3 9a5 5 0 1010 0A5 5 0 103 9m9 3 9 9m-3-3 2-2m-5-1 2-2',
  spark: 'M12 1l2.8 8.1L23 12l-8.2 2.9L12 23l-2.8-8.1L1 12l8.2-2.9Z',
  socket:
    'M7 4h10a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4zm0 6h10a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4zm0 6h10a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4z',
  heart: 'M12 21 3 12C-2 4 7 0 12 7 17 0 26 4 21 12Z',
  flight: 'M3 11l18-8-8 18-2-8z M11 13 21 3',
  walk: 'M10 4a2 2 0 104 0 2 2 0 10-4 0 M7 13l2-4 4-1-2 7 4 2 1 5M6 21l4-6m3-6 3 4h4',
}
export const icon = name =>
  '<svg class="mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[name] +
  '"/></svg>'
const pic = {
  brick:
    '<path fill="#aabcc6" d="M5 13 21 5l16 8v17l-16 8L5 30z"/><path fill="#eff4ed" d="M5 13 21 5l16 8-16 8z"/><path fill="#d4e4e8" d="M5 13l16 8v17L5 30z"/><ellipse fill="#ffffff" cx="21" cy="8" rx="7" ry="4"/>',
  eye: '<rect fill="#bfd0d6" x="4" y="6" width="33" height="31" rx="6"/><rect fill="#132c43" x="5" y="9" width="29" height="27" rx="4"/><rect fill="#fffef6" x="8" y="12" width="23" height="21" rx="4"/><circle fill="#123346" cx="21" cy="22" r="8"/><circle fill="#fff" cx="18" cy="19" r="2.7"/>',
  jaw: '<path fill="#fcab30" d="M4 7h25l8 6-2 8-6-4H5zM5 28l27-7 3 6-27 9z"/><path fill="#703413" d="M5 17h24l8 4-2 5-9-4H5z"/><circle fill="#223443" cx="32" cy="24" r="7"/><circle fill="#ffa833" cx="32" cy="24" r="3"/>',
  mini: '<path fill="#5b8091" d="M10 9h13l8 16-7 9H9l6-9z"/><path fill="#e7ddbd" d="M5 28h20l2 8H4z"/><circle fill="#068e8b" cx="15" cy="12" r="8"/><circle fill="#62edcc" cx="15" cy="12" r="4"/><circle fill="#248083" cx="26" cy="24" r="6"/>',
  stride:
    '<path stroke="#2c5366" stroke-width="8" fill="none" d="M14 5 29 17 15 33"/><path fill="#f4b153" d="M5 30h19l2 8H4z"/><circle fill="#068e8b" cx="13" cy="8" r="7"/><circle fill="#4ceacd" cx="13" cy="8" r="3"/><circle fill="#cb742c" cx="29" cy="17" r="6"/>',
  ballast:
    '<rect x="5" y="5" width="32" height="32" rx="4" fill="#324553"/><path fill="#c0d2d4" d="M4 8h34v4H4zm0 22h34v4H4z"/><circle fill="#db8733" cx="21" cy="21" r="8"/><circle fill="#162938" cx="21" cy="21" r="4"/>',
  fin: '<path fill="#94b3be" d="M4 20 37 8l-7 19-20 4z"/><path fill="#276674" d="M4 19 37 7l-3 7-30 11z"/><circle fill="#edaa50" cx="9" cy="27" r="6"/>',
  wing: '<path fill="#1d5268" d="M3 30 16 9 39 3l-4 10-7 2 2 7-8 3 2 6-15 6z"/><path fill="#22b4ac" d="M8 28 18 12l20-8-6 9-9 2 6 7-11-2 5 9-11 4z"/><path fill="#edaa50" d="M3 27 15 7 40 2l-3 4-19 6L8 33z"/>',
  coil: '<rect fill="#265067" x="7" y="4" width="28" height="34" rx="5"/><path fill="#de7e36" d="M5 11h32v5H5zm0 8h32v5H5zm0 8h32v5H5z"/><rect x="19" y="6" width="4" height="30" fill="#89fae2"/>',
  seat: '<path fill="#894a38" d="M4 17h23V5h9v25H5z"/><path fill="#eca350" d="M4 17h22l10 6H14zM27 5h10v5H27z"/><path fill="#663318" d="M14 23h6v15h-6z"/><circle fill="#ffbf60" cx="17" cy="33" r="4"/>',
  erase: '<path fill="#dd6379" d="m5 23 18-18 14 14-16 17h-6z"/><path fill="#f9cbc3" d="m5 23 9-9 14 15-7 7h-6z"/>',
}
export const partIcon = name => '<svg class="piece" viewBox="0 0 42 42" aria-hidden="true">' + pic[name] + '</svg>'
