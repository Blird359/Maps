const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const ICONS = {
  layers: svg('M12 3 2 8l10 5 10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5'),
  locate: svg('M20 4 4 11l7 2 2 7z'),
  places: svg('M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'),
  settings: svg('M4 8h16M4 16h16M9 5v6M15 13v6'),
};
