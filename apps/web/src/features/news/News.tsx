import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import type { RunCommand } from "../../ui";
import { ManualNews, Scrapers } from "./content";
import { Published } from "./published/Published";
import { Prepared } from "./prepared/Prepared";

/** Noticias: un solo recorrido (Encontradas → Preparadas → Publicadas) más "Nueva noticia". */
export function News({ sub, commands, snapshots, run, go }: { sub: string; commands: CommandRecord[]; snapshots: Record<string, any>; run: RunCommand; go(sub: string): void }) {
  const props = { commands, snapshots, run };
  return (
    <div className="news-hub">
      {sub === "encontradas" && (
        <>
          <p className="flow-hint">Buscá titulares y prepará los que sirvan. Lo preparado aparece en <button type="button" className="link" onClick={() => go("preparadas")}>Preparadas</button>.</p>
          <Scrapers {...props} />
        </>
      )}
      {sub === "preparadas" && <Prepared {...props} />}
      {sub === "publicadas" && <Published {...props} />}
      {sub === "nueva" && <ManualNews {...props} />}
    </div>
  );
}
