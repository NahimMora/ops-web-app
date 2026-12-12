const PATHS = {
  today: "M3 10.8 12 3l9 7.8V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  video: "M4 5h12v14H4zM16 10l4-3v10l-4-3z",
  news: "M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",
  instagram: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17.5 6.5h.01",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  jobs: "M4 6h16M4 12h16M4 18h10",
} as const;
export type IconKey = keyof typeof PATHS;
export function Icon({ name }: { name: IconKey }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>;
}
