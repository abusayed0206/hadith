const paths = {
  books:   '<path d="M12 6.500C10 5 7 4.500 3.500 4.500v13c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2v-13C17 4.500 14 5 12 6.500zm0 0v13"/>',
  search:  '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  settings:'<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>',
  about:   '<circle cx="12" cy="12" r="8.500"/><path d="M12 11.500v5M12 7.800v.1"/>',
  bookmark:'<path d="M7 4.500h10a1 1 0 0 1 1 1v14l-6-4-6 4v-14a1 1 0 0 1 1-1z"/>',
  ai:      '<path d="M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800zM18.500 16.500l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z"/>',
  back:    '<path d="M14.500 5.500L8 12l6.500 6.500"/>',
  forward: '<path d="M9.500 5.500L16 12l-6.500 6.500"/>',
  copy:    '<rect x="8.500" y="8.500" width="11" height="11" rx="1.500"/><path d="M15.500 8.500V6A1.500 1.500 0 0 0 14 4.500H6A1.500 1.500 0 0 0 4.500 6v8A1.500 1.500 0 0 0 6 15.500h2.500"/>',
  picture: '<rect x="4" y="4.500" width="16" height="15" rx="1.500"/><circle cx="9" cy="9.500" r="1.500"/><path d="M4.500 17l5-4 3.500 2.500 3-2.500 3.500 3"/>',
  link:    '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>',
  share:   '<path d="M12 15V4M8 7.500L12 4l4 3.500M6 11.500v8h12v-8"/>',
  save:    '<path d="M12 4v11M8 11.500l4 3.500 4-3.500M5 19.500h14"/>',
  close:   '<path d="M6 6l12 12M18 6L6 18"/>',
};

export const icon = (name: keyof typeof paths) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
