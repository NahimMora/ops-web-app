/** El bot de WhatsApp manda enlaces a una nota: /?nota=ID */
export const linkedNote = () => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("nota"));
