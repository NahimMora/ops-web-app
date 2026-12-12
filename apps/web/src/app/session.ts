import { createContext, useContext } from "react";
export type Session = { userId: string; email: string; role: string };
export const SessionContext = createContext<Session>({ userId: "", email: "", role: "" });
export const useSession = () => useContext(SessionContext);
