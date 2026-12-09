// Builds the OpenAI plugin directory submission ZIP:
//   dist/traveler-md-openai-<version>.zip
//
// The directory rejects a ZIP whose remote MCP server entry has no
// extensions["com.openai"].auth block. The committed mcp.json cannot carry that
// block: the Agent Plugins 1.0.0 server entry is a closed schema, and spec
// 7.2.1 makes a conforming client skip a server entry with an unknown field.
// So the block is added here, at pack time, and only the ZIP carries it.
//
// The auth values come from the authorization server's published metadata at
// https://connect.traveler.md/.well-known/oauth-authorization-server
// (authorization_endpoint, token_endpoint, and
// client_id_metadata_document_supported for the `cimd` client mode).
//
// The rules checked below come from OpenAI's public plugin docs:
//   https://developers.openai.com/plugins/deploy/submission
//   https://developers.openai.com/plugins/build/plugins
//
// The pure parts are exported so scripts/validate.mjs runs the same checks on
// every `pnpm test` without writing a ZIP, except the dotfile check, which only
// this script runs. Run directly, this script checks the
// pack and writes the ZIP only if every check passes.
//
// Exit code 0 = the ZIP was written. 1 = a check failed and nothing was written.

import { deflateRawSync, crc32 } from 'node:zlib';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The one place the auth values live. Sourced from the authorization server's
// published metadata; see the header comment.
export const OPENAI_AUTH = {
  type: 'oauth',
  authorizationUrl: 'https://connect.traveler.md/v1/oauth/authorize',
  tokenUrl: 'https://connect.traveler.md/v1/oauth/token',
  client: { mode: 'cimd' },
};

// The allow-list. Top-level files are packed as they are, and directories are
// packed recursively. Nothing outside this list reaches the ZIP. A root
// .mcp.json is deliberately absent: the directory ignores it with a warning.
export const PACK_FILES = ['plugin.json', 'mcp.json', 'LICENSE', 'README.md'];
export const PACK_DIRS = ['skills', 'assets'];

const OPENAI_NS = 'com.openai';
const AUTH_TYPES = new Set(['none', 'oauth', 'mixed']);
const CLIENT_MODES = new Set(['provided', 'dcr', 'cimd']);
const AUTH_URL_FIELDS = ['authorizationUrl', 'tokenUrl', 'registrationUrl'];
// Keys whose value would be a credential. Matched on the whole key, so
// `tokenUrl` is not a secret and `token` is.
const SECRET_KEY =
  /^(client[-_]?secret|private[-_]?key|api[-_]?key|(access[-_]?|refresh[-_]?|id[-_]?)?token|secret|password|authorization)$/i;
const SECRET_VALUE = /(bearer\s+\S|sk-[a-z0-9]|ghp_|aws_secret|BEGIN [A-Z ]*PRIVATE KEY)/i;

/** The repo mcp.json plus the auth block on its single server entry. */
export function buildOpenAiMcp(mcp, auth = OPENAI_AUTH) {
  const out = structuredClone(mcp);
  for (const server of Object.values(out.mcpServers ?? {})) {
    server.extensions = {
      ...server.extensions,
      [OPENAI_NS]: { ...server.extensions?.[OPENAI_NS], auth: structuredClone(auth) },
    };
  }
  return out;
}

/**
 * The serialised form written into the ZIP: 2-space JSON with a trailing
 * newline, in the repo formatter's style, where an object or array that holds
 * only scalars sits on one line.
 */
export function serialiseMcp(doc) {
  const text = `${formatJson(doc, '')}\n`;
  if (JSON.stringify(JSON.parse(text)) !== JSON.stringify(doc)) {
    throw new Error('serialiseMcp changed the document');
  }
  return text;
}

function formatJson(value, indent) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const isArray = Array.isArray(value);
  const items = isArray ? value.map((v) => [null, v]) : Object.entries(value);
  const [open, close] = isArray ? ['[', ']'] : ['{', '}'];
  if (items.length === 0) return `${open}${close}`;
  const render = ([k, v], ind) =>
    `${k === null ? '' : `${JSON.stringify(k)}: `}${formatJson(v, ind)}`;
  const flat = items.every(([, v]) => v === null || typeof v !== 'object');
  if (flat) {
    const inner = items.map((item) => render(item, indent)).join(', ');
    return isArray ? `[${inner}]` : `{ ${inner} }`;
  }
  const next = `${indent}  `;
  const lines = items.map((item) => `${next}${render(item, next)}`);
  return `${open}\n${lines.join(',\n')}\n${indent}${close}`;
}

/** Every path the ZIP will contain, relative to `root`, '/'-separated, sorted. */
export function listPackFiles(root = ROOT) {
  const out = [];
  for (const file of PACK_FILES) {
    if (existsSync(join(root, file))) out.push(file);
  }
  for (const dir of PACK_DIRS) {
    for (const file of walk(join(root, dir))) {
      out.push(relative(root, file).split(sep).join('/'));
    }
  }
  return out.sort();
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function checkUrl(results, label, value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    results.push({ ok: false, name: `${label} is an absolute HTTPS URL`, detail: String(value) });
    return;
  }
  const problems = [];
  if (url.protocol !== 'https:') problems.push(`protocol ${url.protocol}`);
  if (url.username || url.password) problems.push('carries credentials');
  if (url.hash) problems.push('carries a fragment');
  results.push({
    ok: problems.length === 0,
    name: `${label} is an absolute HTTPS URL`,
    detail: problems.join(', ') || undefined,
  });
}

function checkAuth(results, at, auth) {
  const r = (ok, name, detail) => results.push({ ok, name: `${at} ${name}`, detail });

  if (auth === null || typeof auth !== 'object' || Array.isArray(auth)) {
    r(false, 'auth is an object', typeof auth);
    return;
  }
  r(AUTH_TYPES.has(auth.type), 'auth.type is none, oauth or mixed', String(auth.type));
  if (auth.type !== 'oauth' && auth.type !== 'mixed') return;

  for (const field of ['authorizationUrl', 'tokenUrl']) {
    r(typeof auth[field] === 'string' && auth[field].length > 0, `auth.${field} is present`);
  }

  const client = auth.client;
  if (client === null || typeof client !== 'object' || Array.isArray(client)) {
    r(false, 'auth.client is an object', typeof client);
    return;
  }
  const mode = client.mode;
  r(CLIENT_MODES.has(mode), 'auth.client.mode is provided, dcr or cimd', String(mode));

  const hasRegistration = auth.registrationUrl !== undefined;
  r(
    hasRegistration === (mode === 'dcr'),
    'auth.registrationUrl is present for and only for dcr',
    `mode ${mode}, registrationUrl ${hasRegistration ? 'present' : 'absent'}`,
  );

  const hasClientId = client.clientId !== undefined;
  r(
    hasClientId === (mode === 'provided'),
    'auth.client.clientId is present for and only for provided',
    `mode ${mode}, clientId ${hasClientId ? 'present' : 'absent'}`,
  );

  if (mode === 'cimd' || mode === 'dcr') {
    const extra = Object.keys(client).filter((k) => k !== 'mode');
    r(extra.length === 0, `auth.client holds only mode for ${mode}`, extra.join(', ') || undefined);
  }

  for (const field of AUTH_URL_FIELDS) {
    if (auth[field] !== undefined) checkUrl(results, `${at} auth.${field}`, auth[field]);
  }
}

// Every key path whose name is secret-shaped, and every string value that looks
// like a credential, anywhere in the document.
function findSecrets(node, path = '') {
  const hits = [];
  if (typeof node === 'string') {
    if (SECRET_VALUE.test(node)) hits.push(path || '/');
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => hits.push(...findSecrets(v, `${path}[${i}]`)));
  } else if (node !== null && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      const at = path ? `${path}.${k}` : k;
      if (SECRET_KEY.test(k)) hits.push(at);
      hits.push(...findSecrets(v, at));
    }
  }
  return hits;
}

/**
 * Checks a pack without writing it. Returns [{ ok, name, detail }].
 *   mcp      the OpenAI mcp.json object (after buildOpenAiMcp)
 *   manifest the plugin.json object
 *   files    the archive paths (listPackFiles)
 *   rejectDotfiles  also fail on any dotfile in `files`; the packer sets it,
 *                   `pnpm validate` does not
 */
export function checkOpenAiPack({ mcp, manifest, files, rejectDotfiles = false }) {
  const results = [];
  const r = (ok, name, detail) => results.push({ ok, name, detail });

  const servers = Object.entries(mcp?.mcpServers ?? {});
  r(servers.length === 1, 'openai pack declares exactly one MCP server', `${servers.length}`);

  for (const [name, server] of servers) {
    const at = `openai pack mcpServers.${name}`;
    checkUrl(results, `${at} url`, server.url);
    checkAuth(results, at, server.extensions?.[OPENAI_NS]?.auth);

    const headers = server.headers ?? {};
    const headerCount =
      headers !== null && typeof headers === 'object' ? Object.keys(headers).length : 1;
    r(headerCount === 0, `${at} headers are absent or empty`, `${headerCount} header(s)`);
  }

  for (const [label, doc] of [
    ['mcp.json', mcp],
    ['plugin.json', manifest],
  ]) {
    const hits = findSecrets(doc);
    r(
      hits.length === 0,
      `openai pack ${label} carries no secret-shaped key or value`,
      hits.join(', ') || undefined,
    );
  }

  const ext = manifest?.extensions?.[OPENAI_NS] ?? {};
  const appHookKeys = ['apps', 'hooks'].filter((k) => k in ext);
  r(
    appHookKeys.length === 0,
    `openai pack plugin.json declares no apps or hooks under ${OPENAI_NS}`,
    appHookKeys.join(', ') || undefined,
  );

  const appHookPaths = files.filter((f) => {
    const parts = f.split('/');
    return (
      parts.includes('.app.json') || parts.slice(0, -1).some((p) => p === 'apps' || p === 'hooks')
    );
  });
  r(
    appHookPaths.length === 0,
    'openai pack file list has no .app.json, apps/ or hooks/ path',
    appHookPaths.join(', ') || undefined,
  );

  // Packer only. An untracked editor file such as .DS_Store under skills/ is
  // harmless in the repo, so `pnpm validate` does not fail on it, but it must
  // never reach the ZIP.
  if (rejectDotfiles) {
    const dotfiles = files.filter((f) => f.split('/').some((p) => p.startsWith('.')));
    r(
      dotfiles.length === 0,
      'openai pack file list has no dotfiles',
      dotfiles.join(', ') || undefined,
    );
  }

  const manifests = files.filter((f) => f === 'plugin.json' || f.endsWith('/plugin.json'));
  r(
    manifests.length === 1 && manifests[0] === 'plugin.json',
    'openai pack has one plugin root, with plugin.json at the archive root',
    manifests.join(', ') || 'none',
  );

  const missing = PACK_FILES.filter((f) => !files.includes(f));
  r(
    missing.length === 0,
    'openai pack contains every allow-listed root file',
    missing.join(', ') || undefined,
  );

  return results;
}

// --- ZIP writer -------------------------------------------------------------
//
// A minimal PKZIP writer: one local header per file, a central directory and an
// end record. No ZIP64, no directory entries. Entries are sorted and every
// timestamp is 1980-01-01 00:00, so the same inputs give the same bytes.

const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
const UTF8_FLAG = 0x0800;

export function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const { name, data } of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const deflated = deflateRawSync(data, { level: 9 });
    const store = deflated.length >= data.length;
    const body = store ? data : deflated;
    const method = store ? 0 : 8;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8_FLAG, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4); // made by: Unix, spec 2.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(UTF8_FLAG, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38); // regular file, rw-r--r--
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);

    offset += local.length + nameBuf.length + body.length;
  }

  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const count = centrals.length / 2;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, ...centrals, end]);
}

// --- Main -------------------------------------------------------------------

function main() {
  const pluginRaw = readFileSync(join(ROOT, 'plugin.json'));
  const manifest = JSON.parse(pluginRaw.toString('utf8'));
  const mcp = buildOpenAiMcp(JSON.parse(readFileSync(join(ROOT, 'mcp.json'), 'utf8')));
  const files = listPackFiles(ROOT);

  const results = checkOpenAiPack({ mcp, manifest, files, rejectDotfiles: true });
  const failures = results.filter((x) => !x.ok);
  for (const x of results) {
    console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.detail ? `: ${x.detail}` : ''}`);
  }
  if (failures.length > 0) {
    console.log(`\n${failures.length} check(s) FAILED; no ZIP written`);
    process.exitCode = 1;
    return;
  }

  const entries = files.map((name) => {
    if (name === 'mcp.json') return { name, data: Buffer.from(serialiseMcp(mcp), 'utf8') };
    if (name === 'plugin.json') return { name, data: pluginRaw };
    const full = join(ROOT, name);
    if (!lstatSync(full).isFile()) throw new Error(`${name} is not a regular file`);
    return { name, data: readFileSync(full) };
  });

  const out = join(ROOT, 'dist', `traveler-md-openai-${manifest.version}.zip`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, buildZip(entries));
  console.log(`\nwrote ${relative(ROOT, out)} (${entries.length} files)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
