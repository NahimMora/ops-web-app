import { getCommand } from "../api";

/** "Local API 409: {"detail":"..."}" -> el detalle. */
function reason(message: string | null): string {
  return /"detail":"([^"]+)"/.exec(message ?? "")?.[1] ?? message ?? "El backend rechazó la respuesta";
}

/** Espera el comando. Vacío si salió bien; si no, por qué lo rechazó el backend. */
export async function commandRefusal(id: string, tries = 60): Promise<string> {
  for (let i = 0; i < tries; i++) {
    const command = await getCommand(id).catch(() => null);
    if (command?.completedAt) return command.status === "completed" ? "" : reason(command.errorMessage);
    await new Promise((done) => setTimeout(done, 2000));
  }
  return "Sin respuesta de la PC. Revisá Trabajos antes de repetir el pedido.";
}
