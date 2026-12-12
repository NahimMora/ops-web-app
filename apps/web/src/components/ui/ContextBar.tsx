import type { ReactNode } from "react";

/** Barra de acción fija abajo (sobre la navegación) mientras hay algo seleccionado. */
export function ContextBar({ children }: { children: ReactNode }) {
  return <div className="context-bar" role="region" aria-label="Acciones de la selección">{children}</div>;
}
