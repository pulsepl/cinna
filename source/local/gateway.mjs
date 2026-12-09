// LOCAL ONLY. Stands in for a hosted Supabase project's API gateway:
//   /auth/v1/*    -> Supabase Auth (GoTrue), the same server hosted Supabase runs
//   /storage/v1/* -> Supabase Storage, when one is running
//   /rest/v1/*    -> PostgREST semantics for what Cinna uses: RPC calls and plain table access.
// Every /rest/v1 request runs inside a transaction as the caller's database role with the caller's
// JWT claims, so grants and row-level security are enforced by the real database, as in production.
// It never trusts a token it cannot verify. Run with: node gateway.mjs (see stack.sh for the env).
import http from 'node:http';
import crypto from 'node:crypto';
import pg from 'pg';

const SECRET = process.env.JWT_SECRET;
const AUTH = new URL(process.env.AUTH_URL || 'http://127.0.0.1:9999');
const STORAGE = process.env.STORAGE_URL ? new URL(process.env.STORAGE_URL) : null;
const PORT = Number(process.env.GATEWAY_PORT || 54321);
const pool = new pg.Pool({ connectionString: process.env.DB_URL, max: 12 });
const ROLES = new Set(['anon', 'authenticated', 'service_role']);
const OPEN_AUTH = /^\/auth\/v1\/(verify|callback|authorize|health)\b/;

class HttpError extends Error {
  constructor(status, code, message, hint = null) { super(message); this.status = status; this.code = code; this.hint = hint; }
}

function verifyJwt(token) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new HttpError(401, 'PGRST301', 'Invalid JWT');
  const expected = crypto.createHmac('sha256', SECRET).update(parts[0] + '.' + parts[1]).digest();
  const given = Buffer.from(parts[2], 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) throw new HttpError(401, 'PGRST301', 'Invalid JWT signature');
  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  if (claims.exp && claims.exp < Date.now() / 1000) throw new HttpError(401, 'PGRST303', 'JWT expired');
  if (!ROLES.has(claims.role)) throw new HttpError(401, 'PGRST301', 'JWT role not allowed');
  return claims;
}

function corsHeaders(req) {
  return {
    'access-control-allow-origin': req.headers.origin || '*',
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': req.headers['access-control-request-headers'] || 'authorization,apikey,content-type,x-client-info,prefer,x-upsert',
    'access-control-expose-headers': 'content-range,x-supabase-api-version',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

function send(res, status, body, headers) {
  if (status === 204 || body === undefined) { res.writeHead(status, headers); return res.end(); }
  res.writeHead(status, { ...headers, 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function proxy(req, res, target, prefix, ch) {
  const path = req.url.slice(prefix.length) || '/';
  const headers = { ...req.headers, host: target.host };
  const up = http.request({ hostname: target.hostname, port: target.port, path, method: req.method, headers }, (r) => {
    const h = { ...r.headers };
    for (const k of Object.keys(h)) if (k.startsWith('access-control-')) delete h[k];
    res.writeHead(r.statusCode, { ...h, ...ch });
    r.pipe(res);
  });
  up.on('error', () => send(res, 502, { message: 'Upstream service unavailable' }, ch));
  req.pipe(up);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 1_000_000) reject(new HttpError(413, 'PGRST413', 'Payload too large')); chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve(null);
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())); } catch { reject(new HttpError(400, 'PGRST102', 'Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

// PostgREST's mapping of database errors to HTTP statuses (the subset that matters here).
function mapError(e, role) {
  if (e instanceof HttpError) return [e.status, { code: e.code, message: e.message, details: null, hint: e.hint }];
  const code = e.code || '';
  let status = 400;
  if (/^PT\d{3}$/.test(code)) status = Number(code.slice(2));
  else if (code === '42501') status = role === 'anon' ? 401 : 403;
  else if (code === '42883' || code === '42P01') status = 404;
  else if (code === '23505' || code === '23503') status = 409;
  else if (/^(08|53|57)/.test(code)) status = 503;
  else if (/^(XX|58)/.test(code)) status = 500;
  return [status, { code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null }];
}

async function asRole(claims, req, path, work) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(`set local role ${client.escapeIdentifier(claims.role)}`);
    await client.query(
      `select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true),
              set_config('request.jwt.claim.role', $3, true), set_config('request.method', $4, true),
              set_config('request.path', $5, true), set_config('request.headers', $6, true)`,
      [JSON.stringify(claims), claims.sub || '', claims.role, req.method, path,
       JSON.stringify({ 'user-agent': req.headers['user-agent'] || '', 'x-forwarded-for': req.socket.remoteAddress || '' })]);
    const out = await work(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function callRpc(client, fn, args) {
  args = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const { rows } = await client.query(
    `select p.proargnames as names, p.proargmodes::text[] as modes, p.pronargs as nargs, p.pronargdefaults as ndef,
            array(select format_type(t, null) from unnest(p.proargtypes) t) as types,
            format_type(p.prorettype, null) as ret, p.proretset as setof
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = $1`, [fn]);
  const keys = Object.keys(args);
  const proc = rows.find((p) => {
    const names = (p.names || []).slice(0, p.nargs);
    const required = names.slice(0, p.nargs - p.ndef);
    return keys.every((k) => names.includes(k)) && required.every((k) => keys.includes(k));
  });
  if (!proc) throw new HttpError(404, 'PGRST202', `Could not find the function public.${fn}(${keys.join(', ')}) in the schema cache`);
  const names = (proc.names || []).slice(0, proc.nargs);
  const values = [];
  const parts = keys.map((k, i) => {
    const type = proc.types[names.indexOf(k)];
    const v = args[k];
    values.push(v === null ? null : (type === 'json' || type === 'jsonb' || (typeof v === 'object' && !Array.isArray(v))) ? JSON.stringify(v) : Array.isArray(v) ? v : String(v));
    return `${client.escapeIdentifier(k)} := $${i + 1}::${type}`;
  });
  const call = `public.${client.escapeIdentifier(fn)}(${parts.join(', ')})`;
  const sql = proc.setof ? `select coalesce(json_agg(_r), '[]'::json) as v from ${call} _r` : `select ${call} as v`;
  const { rows: out } = await client.query(sql, values);
  return proc.ret === 'void' ? undefined : out[0].v;
}

async function tableOp(client, method, table, url, body) {
  if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new HttpError(404, 'PGRST205', 'Unknown table');
  const t = `public.${client.escapeIdentifier(table)}`;
  const filters = [];
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
    const m = /^eq\.(.*)$/s.exec(v);
    if (!m) throw new HttpError(400, 'PGRST100', 'Only eq filters are supported locally');
    filters.push([k, m[1]]);
  }
  const values = filters.map((f) => f[1]);
  const where = filters.length ? ' where ' + filters.map(([k], i) => `${client.escapeIdentifier(k)}::text = $${i + 1}`).join(' and ') : '';
  let sql;
  if (method === 'GET') sql = `select * from ${t}${where} limit 1000`;
  else if (method === 'DELETE') sql = `delete from ${t}${where} returning *`;
  else if (method === 'PATCH') {
    const cols = Object.keys(body || {});
    if (!cols.length) throw new HttpError(400, 'PGRST102', 'Empty update');
    const sets = cols.map((c, i) => { values.push(body[c] !== null && typeof body[c] === 'object' ? JSON.stringify(body[c]) : body[c]); return `${client.escapeIdentifier(c)} = $${values.length}`; });
    sql = `update ${t} set ${sets.join(', ')}${where} returning *`;
  } else if (method === 'POST') {
    const row = Array.isArray(body) ? body[0] : body;
    const cols = Object.keys(row || {});
    const ph = cols.map((c) => { values.push(row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c]); return `$${values.length}`; });
    sql = `insert into ${t} (${cols.map((c) => client.escapeIdentifier(c)).join(', ')}) values (${ph.join(', ')}) returning *`;
  } else throw new HttpError(405, 'PGRST117', 'Unsupported method');
  const { rows } = await client.query(sql, values);
  return rows;
}

http.createServer(async (req, res) => {
  const ch = corsHeaders(req);
  if (req.method === 'OPTIONS') return send(res, 204, undefined, ch);
  let role = 'anon';
  try {
    const url = new URL(req.url, 'http://local');
    if (url.pathname === '/health') return send(res, 200, { ok: true }, ch);
    const needsKey = !(url.pathname.startsWith('/auth/v1') && OPEN_AUTH.test(url.pathname));
    const apikey = req.headers.apikey || url.searchParams.get('apikey');
    if (needsKey) {
      if (!apikey) throw new HttpError(401, 'PGRST301', 'No API key found in request', 'No `apikey` request header or url param was found.');
      verifyJwt(apikey);
    }
    if (url.pathname.startsWith('/auth/v1')) return proxy(req, res, AUTH, '/auth/v1', ch);
    if (url.pathname.startsWith('/storage/v1')) {
      if (!STORAGE) throw new HttpError(503, 'storage_unavailable', 'Storage is not running locally');
      return proxy(req, res, STORAGE, '/storage/v1', ch);
    }
    if (!url.pathname.startsWith('/rest/v1/')) throw new HttpError(404, 'not_found', 'Not found');
    const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const claims = verifyJwt(bearer || apikey);
    role = claims.role;
    const body = req.method === 'GET' || req.method === 'DELETE' ? null : await readBody(req);
    const path = url.pathname.slice('/rest/v1/'.length);
    const result = await asRole(claims, req, url.pathname, (c) =>
      path.startsWith('rpc/') ? callRpc(c, path.slice(4), body) : tableOp(c, req.method, path, url, body));
    if (result === undefined) return send(res, 204, undefined, ch);
    return send(res, req.method === 'POST' && !path.startsWith('rpc/') ? 201 : 200, result, ch);
  } catch (e) {
    const [status, body] = mapError(e, role);
    if (status >= 500) console.error(e);
    return send(res, status, body, ch);
  }
}).listen(PORT, '127.0.0.1', () => console.log(`gateway on http://127.0.0.1:${PORT}`));
