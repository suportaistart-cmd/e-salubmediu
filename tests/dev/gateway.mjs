// Gateway local minimal pentru probe în browser fără Supabase complet:
// /rest/v1 → PostgREST, /auth/v1 → autentificare simplă (JWT HS256), /storage/v1 → fișiere pe disc.
// Doar pentru dezvoltare. Pornire: node tests/dev/gateway.mjs
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const SECRET = process.env.JWT_SECRET ?? "super-secret-jwt-token-with-at-least-32-characters";
const REST = process.env.REST_URL ?? "http://localhost:3001";
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres@localhost:54329/salub_dev" });
const DIR = process.env.STORAGE_DIR ?? "/var/tmp/salub-storage";
const parole = new Map(); // email -> {id, parola}
const refresh = new Map();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(payload) {
  const h = b64({ alg: "HS256", typ: "JWT" }), p = b64(payload);
  const s = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
}
function verifica(token) {
  const [h, p, s] = (token ?? "").split(".");
  if (!s || crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url") !== s) return null;
  return JSON.parse(Buffer.from(p, "base64url").toString());
}
const user = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, user_metadata: u.meta ?? {}, app_metadata: { provider: "email" }, created_at: new Date().toISOString() });
function sesiune(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const rt = crypto.randomUUID();
  refresh.set(rt, u);
  return { access_token: jwt({ sub: u.id, role: "authenticated", aud: "authenticated", email: u.email, exp }), token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: rt, user: user(u) };
}
const corp = (req) => new Promise((r) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => r(Buffer.concat(c))); });
const json = (res, code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname.startsWith("/auth/v1")) {
      const p = url.pathname.slice(8);
      const body = req.method === "POST" ? JSON.parse((await corp(req)).toString() || "{}") : {};
      if (p === "/signup") {
        if (parole.has(body.email)) return json(res, 422, { msg: "User already registered", error_code: "user_already_exists" });
        const { rows } = await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [body.email, body.data ?? {}]);
        const u = { id: rows[0].id, email: body.email, parola: body.password, meta: body.data };
        parole.set(body.email, u);
        return json(res, 200, sesiune(u));
      }
      if (p === "/token" && url.searchParams.get("grant_type") === "password") {
        const u = parole.get(body.email);
        if (!u || u.parola !== body.password) return json(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials", msg: "Invalid login credentials" });
        return json(res, 200, sesiune(u));
      }
      if (p === "/token" && url.searchParams.get("grant_type") === "refresh_token") {
        const u = refresh.get(body.refresh_token);
        if (!u) return json(res, 400, { error: "invalid_grant", msg: "Invalid Refresh Token" });
        return json(res, 200, sesiune(u));
      }
      if (p === "/user") {
        const c = verifica((req.headers.authorization ?? "").replace(/^Bearer /, ""));
        const u = c && [...parole.values()].find((x) => x.id === c.sub);
        return u ? json(res, 200, user(u)) : json(res, 401, { msg: "invalid JWT" });
      }
      if (p === "/logout") { res.writeHead(204); return res.end(); }
      return json(res, 404, { msg: "not implemented: " + p });
    }
    if (url.pathname.startsWith("/storage/v1/object/")) {
      const cale = decodeURIComponent(url.pathname.replace("/storage/v1/object/", ""));
      const f = path.join(DIR, cale);
      if (req.method === "POST" || req.method === "PUT") {
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, await corp(req));
        return json(res, 200, { Key: cale, Id: crypto.randomUUID() });
      }
      if (fs.existsSync(f)) { res.writeHead(200); return res.end(fs.readFileSync(f)); }
      return json(res, 404, { message: "not found" });
    }
    if (url.pathname.startsWith("/rest/v1")) {
      const tinta = REST + url.pathname.slice(8) + url.search;
      const h = { ...req.headers }; delete h.host; delete h["content-length"];
      const auth = (h.authorization ?? "").replace(/^Bearer /, "");
      if (!verifica(auth)) delete h.authorization; // cheia anon din dev nu e un JWT
      const r = await fetch(tinta, { method: req.method, headers: h, body: ["GET", "HEAD"].includes(req.method) ? undefined : await corp(req) });
      const out = Buffer.from(await r.arrayBuffer());
      const hh = {}; r.headers.forEach((v, k) => { if (!["content-encoding", "transfer-encoding", "content-length"].includes(k)) hh[k] = v; });
      res.writeHead(r.status, hh); return res.end(out);
    }
    json(res, 404, { msg: "not found" });
  } catch (e) {
    json(res, 500, { msg: String(e) });
  }
}).listen(54321, () => console.log("gateway pe :54321"));
