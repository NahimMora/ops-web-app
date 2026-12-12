export type IconName = "home" | "manual-news" | "news" | "scraper" | "video" | "automation" | "queue" | "audit" | "security";


export function NavIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    home: "M3 10.8 12 3l9 7.8V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
    "manual-news": "M5 3h10l4 4v14H5zM15 3v5h5M9 13h6M12 10v6",
    news: "M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",
    scraper: "M4 6h16M7 12h10M10 18h4",
    video: "M4 5h12v14H4zM16 10l4-3v10l-4-3z",
    automation: "M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    queue: "M4 6h16M4 12h16M4 18h10",
    audit: "M6 3h12v18H6zM9 8h6m-6 4h6m-6 4h4",
    security: "M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6Z",
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}
