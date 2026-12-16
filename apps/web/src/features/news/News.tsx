import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import type { RunCommand } from "../../ui";
import { ManualNews } from "./manual/ManualNews";
import { Found } from "./found/Found";
import { Published } from "./published/Published";
import { Prepared } from "./prepared/Prepared";

/** Noticias: un solo recorrido (Encontradas → Preparadas → Publicadas) más "Nueva noticia". */
export function News({ sub, item = "", onOpen, commands, snapshots, run, go }: { sub: string; item?: string; onOpen?(item: string | null): void; commands: CommandRecord[]; snapshots: Record<string, any>; run: RunCommand; go(sub: string): void }) {
  const props = { commands, snapshots, run };
  const opener = { open: item, setOpen: (key: string) => onOpen?.(key || null) };
  return (
    <div className="news-hub">
      {sub === "encontradas" && <Found {...props} go={go} />}
      {sub === "preparadas" && <Prepared {...props} {...opener} />}
      {sub === "publicadas" && <Published {...props} {...opener} />}
      {sub === "nueva" && <ManualNews {...props} />}
    </div>
  );
}
