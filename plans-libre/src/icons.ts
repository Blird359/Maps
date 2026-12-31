const P = {
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21',
  back: 'M20 12H5M11 5l-7 7 7 7',
  close: 'm6 6 12 12M18 6 6 18',
  menu: 'M4 6h16M4 12h16M4 18h16',
  layers: 'm12 3 9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
  locate: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 1.5V5M12 19v3.5M1.5 12H5M19 12h3.5',
  compassMode: 'm12 3 7 17-7-4-7 4z',
  directions: 'M12 2 22 12 12 22 2 12zM9 15v-3.5A1.5 1.5 0 0 1 10.5 10H15M13 7.5l2.5 2.5-2.5 2.5',
  navigation: 'm12 3 7 17-7-4-7 4z',
  explore: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  offline: 'M7 18a5 5 0 0 1-.5-9.9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.500M12 11v9M8.500 17l3.500 3.500 3.500-3.500',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM9 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  walk: 'M13.500 3a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM10 21l2-6-2-3 1-4.500 3 2 3 2M12 15l3 2 1 4M11 7.500l-3 2v3.500',
  bike: 'M5.500 13.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM18.500 13.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM5.500 17l4-8h6l3 8M9.500 9l3 8M13 5h3l-.500 4',
  car: 'M5 11l1.500-5h11l1.500 5M4 11h16v7H4zM6 18v2M18 18v2M7 14.500h2M15 14.500h2',
  route: 'M6 16a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM18 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8.5 18.5H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5',
  swap: 'M8 4v15M4 15l4 4 4-4M16 20V5M12 9l4-4 4 4',
  history: 'M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 2',
  home: 'm3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
  work: 'M3 8h18v12H3zM9 8V4h6v4M3 13h18',
  phone: 'M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  share: 'M12 16V3M8 7l4-4 4 4M5 12v9h14v-9',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  external: 'M14 4h6v6M20 4l-9 9M18 13v7H4V6h7',
  star: 'm12 3 2.800 5.700 6.200.900-4.500 4.400 1.100 6.200-5.600-3-5.600 3 1.100-6.200L3 9.600l6.200-.900z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  upload: 'M12 16V4M7 9l5-5 5 5M4 19v2h16v-2',
  download: 'M12 3v12M7 10l5 5 5-5M4 19v2h16v-2',
  plus: 'M12 5v14M5 12h14',
  edit: 'm4 16-1 5 5-1L20 8l-4-4zM14 6l4 4',
  check: 'm5 12 4 4L19 6',
  chevron: 'm9 5 7 7-7 7',
  volume: 'M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  mute: 'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6',
  box: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4',
  more: 'M5 12h.010M12 12h.010M19 12h.010',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7h.010',
  palette: 'M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3c2 0 3-1 3-3 0-5-4-9-9-9zM7 11h.010M10 7h.010M15 7.500h.010',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  shield: 'M12 3 4 6v6c0 5 3.500 8 8 9 4.500-1 8-4 8-9V6z',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.010M8 17h.010',
};

export type IconName = keyof typeof P;
export const svg = (d: string, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const iconSvg = (name: IconName) => svg(P[name]);
export function icon(name: IconName, cls = ''): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = `icon ${cls}`;
  span.innerHTML = iconSvg(name);
  return span;
}
