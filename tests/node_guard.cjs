// Barrera de las pruebas para procesos Node (ver sitecustomize.py): sin archivos .env reales, sin Internet y sin
// hablar con los servicios reales de esta PC. A un navegador lanzado desde Node se le anula el DNS.
"use strict";
const fs = require("node:fs");
const net = require("node:net");
const dns = require("node:dns");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");

if (!globalThis.__testGuard) {
  globalThis.__testGuard = true;
  const LIVE_PORTS = new Set([8000, 8791, 8793, 8794]);
  const local = (host) => !host || /^(localhost|127(\.\d+){3}|::1|0\.0\.0\.0|::|\[::1\])$/i.test(String(host));
  const deny = (kind, what) => {
    if (process.env.TEST_GUARD_LOG) fs.appendFileSync(process.env.TEST_GUARD_LOG, `${kind}\t${String(what).slice(0, 200)}\n`);
    return Object.assign(new Error(`bloqueado en pruebas (${kind}): ${what}`), { code: "EACCES" });
  };

  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function guarded(...args) {
    const first = Array.isArray(args[0]) ? args[0][0] : args[0];
    const options = first && typeof first === "object" ? first : { port: first, host: typeof args[1] === "string" ? args[1] : undefined };
    if (!options.path) {
      const error = !local(options.host) ? deny("conexion", options.host)
        : LIVE_PORTS.has(Number(options.port)) ? deny("servicio-real", options.port) : null;
      if (error) { process.nextTick(() => this.destroy(error)); return this; }
    }
    return connect.apply(this, args);
  };
  const lookup = dns.lookup;
  dns.lookup = function guarded(host, ...rest) {
    if (local(host)) return lookup.call(dns, host, ...rest);
    const callback = rest[rest.length - 1];
    process.nextTick(() => callback(deny("dns", host)));
    return {};
  };

  const temp = fs.realpathSync.native(os.tmpdir()).toLowerCase();
  const secret = (file) => {
    if (typeof file !== "string") return false;
    const full = path.resolve(file);
    return /(^|[\\/])(\.env(\.(?!example$|sample$|template$)[\w-]+)?|\.secrets[\\/].+|baileys-service[\\/]auth[\\/].+)$/i.test(full)
      && !full.toLowerCase().startsWith(temp);
  };
  const missing = (file) => Object.assign(new Error(`ENOENT: oculto en pruebas, open '${file}'`), { code: "ENOENT" });
  for (const name of ["readFileSync", "openSync"]) {
    const original = fs[name];
    fs[name] = function guarded(file, ...rest) {
      if (secret(file)) throw missing(file);
      return original.call(fs, file, ...rest);
    };
  }
  const readFile = fs.promises.readFile;
  fs.promises.readFile = async function guarded(file, ...rest) {
    if (secret(file)) throw missing(file);
    return readFile.call(fs.promises, file, ...rest);
  };

  const spawn = childProcess.spawn;
  childProcess.spawn = function guarded(file, args, options) {
    if (Array.isArray(args) && /(chrome|chromium|msedge|chrome-headless-shell)(\.exe)?$/i.test(String(file))) {
      args = ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1", "--no-proxy-server", ...args];
    }
    return spawn.call(childProcess, file, args, options);
  };
  require("node:module").syncBuiltinESMExports();
}
