'use client';

const paths = {
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',
  canvas: 'M4 5h16v14H4zM8 2v6m8-6v6M8 16v6m8-6v6',
  text: 'M4 5h16M12 5v15M8 20h8',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  audio: 'M9 18V5l11-2v13M9 18c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 0 3 2Zm11-2c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 0 3 2Z',
  captions: 'M3 5h18v14H3zM6 10h4m3 0h5M6 14h6m3 0h3',
  spark: 'm12 2 2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2Zm7 14 1 2.5 2 1-2 1-1 2.5-1-2.5-2-1 2-1 1-2.5Z',
  undo: 'M9 6 4 11l5 5M4 11h10a6 6 0 0 1 6 6',
  redo: 'm15 6 5 5-5 5m5-5H10a6 6 0 0 0-6 6',
  pointer: 'm5 3 14 11-7 1-3 6-4-18Z',
  hand: 'M8 12V6a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v7-5a2 2 0 0 1 4 0v9c0 5-3 7-7 7-3 0-5-2-7-5l-3-5c-1-3 2-4 4-2l1 2Z',
  chevron: 'm7 10 5 5 5-5',
  left: 'm15 5-7 7 7 7',
  play: 'm8 5 11 7-11 7V5Z',
  pause: 'M8 5v14m8-14v14',
  prev: 'M5 5v14m13-14L8 12l10 7V5Z',
  next: 'M19 5v14M6 5l10 7-10 7V5Z',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  split: 'M5 4v16m14-16v16M9 8l6 8m0-8-6 8',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  trash: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13',
  minus: 'M5 12h14',
  fit: 'M3 7v10m18-10v10M5 12h14m-10-3-3 3 3 3m6-6 3 3-3 3',
  alignL: 'M4 5h16M4 10h10M4 15h16M4 20h10',
  alignC: 'M4 5h16M7 10h10M4 15h16M7 20h10',
  alignR: 'M4 5h16m-10 5h10M4 15h16m-10 5h10',
  folder: 'M3 6h7l2 3h9v11H3z',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  check: 'm4 12 5 5L20 6',
  link: 'M9 15 15 9m-7 4-2 2a4 4 0 0 0 6 6l4-4a4 4 0 0 0 0-6m0 0 2-2a4 4 0 0 0-6-6L8 7a4 4 0 0 0 0 6',
  volume: 'M3 9h4l5-5v16l-5-5H3zM16 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5'
};
export function Icon({name, size=18, className=''}) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.spark}/></svg>;
}
export function Mark() {
  return <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true"><path d="M5 6.5 30 17a2 2 0 0 1 0 3L5 30.5V6.5Z" fill="#48d5ed"/><path d="m11 12 15 6.5L11 25V12Z" fill="#142631"/><path d="m11 12 5 2.2v8.6L11 25V12Z" fill="#28a8f5"/></svg>;
}
