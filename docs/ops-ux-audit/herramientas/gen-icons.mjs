import fs from "node:fs";
const dir = process.argv[2], out = process.argv[3];
const map = { home: "house", back: "arrow-left", menu: "menu", search: "search", filter: "sliders-horizontal", sort: "arrow-up-down",
  refresh: "refresh-cw", news: "newspaper", video: "clapperboard", link: "link", upload: "upload", download: "download", copy: "copy",
  edit: "pencil", save: "save", publish: "send", select: "square-check", preview: "eye", history: "history", clock: "clock",
  calendar: "calendar", alert: "triangle-alert", processing: "loader-circle", success: "circle-check", fail: "circle-x", info: "info",
  settings: "settings", more: "ellipsis", expand: "chevron-down", collapse: "chevron-up", next: "chevron-right", close: "x", plus: "plus",
  image: "image", external: "external-link", trash: "trash-2", play: "play", maximize: "maximize-2", bell: "bell", wrench: "wrench",
  activity: "activity", user: "user", logout: "log-out", check: "check", inbox: "inbox", ai: "sparkles", jobs: "list-checks",
  instagram: "instagram", facebook: "facebook", youtube: "youtube", x: "twitter", whatsapp: "message-circle", web: "globe", file: "file-play" };
const MARK = "const __iconNode = ";
const lines = [];
for (const [key, file] of Object.entries(map)) {
  const src = fs.readFileSync(`${dir}/${file}.js`, "utf8").replace(/\r/g, "");
  const start = src.indexOf(MARK) + MARK.length;
  const end = src.indexOf("\nconst ", start);
  if (start < MARK.length || end < 0) throw new Error(file);
  const literal = src.slice(start, end).trim().replace(/;$/, "");
  const nodes = Function(`return ${literal}`)().map(([tag, attrs]) => { const { key: _k, ...rest } = attrs; return [tag, rest]; });
  lines.push(`  ${JSON.stringify(key)}: ${JSON.stringify(nodes)},`);
}
const header = `// Íconos SVG de Lucide (lucide-react 0.555.0, licencia ISC: ./icons/LICENSE-lucide.txt), copiados como datos.
// Generado con un script a partir del paquete oficial; no se agrega la dependencia.
// Los de redes (instagram, facebook, youtube, twitter, message-circle, globe) son trazos de Lucide, no logotipos oficiales:
// se usan como señal junto al nombre de la plataforma, nunca solos.
type Node = [string, Record<string, string | number>];
const ICONS: Record<string, Node[]> = {
${lines.join("\n")}
};
export type IconName = ${Object.keys(map).map((k) => JSON.stringify(k)).join(" | ")};

export function Icon({ name, size = 20, label, className = "" }: { name: IconName; size?: number; label?: string; className?: string }) {
  return (
    <svg className={\`icon \${className}\`.trim()} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {ICONS[name]!.map(([tag, attrs], index) => {
        const Tag = tag as "path";
        return <Tag key={index} {...(attrs as Record<string, string>)} />;
      })}
    </svg>
  );
}
`;
fs.writeFileSync(out, header);
console.log(Object.keys(map).length, "iconos");
