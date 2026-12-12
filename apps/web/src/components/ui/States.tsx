import type { ReactNode } from "react";
import { Icon, type IconName } from "../Icon";

export function EmptyState({ icon = "inbox", title, detail, action }: { icon?: IconName; title: string; detail?: string; action?: ReactNode }) {
  return <div className="state-box"><Icon name={icon} size={28} /><strong>{title}</strong>{detail && <span>{detail}</span>}{action}</div>;
}
export function LoadingState({ text = "Cargando…" }: { text?: string }) {
  return <div className="state-box" role="status"><Icon name="processing" size={24} className="spin" /><span>{text}</span></div>;
}
export function ErrorState({ text, action }: { text: string; action?: ReactNode }) {
  return <div className="state-box is-error" role="alert"><Icon name="fail" size={24} /><span>{text}</span>{action}</div>;
}
