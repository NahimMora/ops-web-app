import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../apps/server/src/app.js";
import { config } from "../apps/server/src/config.js";
import { MemoryRepository } from "../apps/server/src/repository.js";
import { hashPassword, tokenHash } from "../apps/server/src/security.js";

let app: FastifyInstance | null = null;
afterEach(async () => { if (app) await app.close(); app = null; });

async function login() {
  const repository = new MemoryRepository();
  const password = "Valid-Test-Password-99!";
  await repository.initialize({ adminEmail: "holasalta@acceso.com", passwordHash: await hashPassword(password), agentId: "pc", agentName: "PC", agentTokenHash: tokenHash("test-agent-token-with-at-least-thirty-two-bytes", "development-token-pepper-change-me") });
  app = await createApp(repository);
  const response = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "holasalta@acceso.com", password } });
  const session = [...(repository as any).sessions.values()][0];
  return { repository, session, cookie: String(response.headers["set-cookie"]).split(";")[0]!, setCookie: String(response.headers["set-cookie"]) };
}
const me = (cookie: string) => app!.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });

describe("sesión que dura mientras se usa (21/12)", () => {
  it("la cookie dura el tope y la sesión se estira con el uso", async () => {
    const { session, cookie, setCookie } = await login();
    expect(setCookie).toContain(`Max-Age=${Math.floor(config.sessionMaxMs / 1000)}`);
    session.expiresAt = new Date(Date.now() + 60 * 60_000).toISOString(); // le queda 1 h
    expect((await me(cookie)).statusCode).toBe(200);
    expect(Date.parse(session.expiresAt)).toBeGreaterThan(Date.now() + config.sessionTtlMs - 60_000);
  });

  it("no escribe en cada pedido si el plazo está casi entero", async () => {
    const { session, cookie } = await login();
    const before = session.expiresAt;
    await me(cookie);
    expect(session.expiresAt).toBe(before);
  });

  it("nunca pasa del tope absoluto desde que se entró", async () => {
    const { session, cookie } = await login();
    const created = Date.now() - config.sessionMaxMs + 30 * 60_000; // entró hace casi el tope
    session.createdAt = new Date(created).toISOString();
    session.expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    await me(cookie);
    expect(Date.parse(session.expiresAt)).toBeLessThanOrEqual(created + config.sessionMaxMs);
  });

  it("una sesión vencida no se revive", async () => {
    const { session, cookie } = await login();
    session.expiresAt = new Date(Date.now() - 1000).toISOString();
    expect((await me(cookie)).statusCode).toBe(401);
  });
});
