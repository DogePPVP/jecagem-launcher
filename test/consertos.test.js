'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { Engine, pool, scrubLog } = require('../src/engine');
const { Mods, PVP } = require('../src/mods');
const auth = require('../src/auth');
const real = globalThis.fetch;
const resp = (o, status = 200) => new Response(JSON.stringify(o), { status });
const pasta = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'jecagem-')); t.after(() => { fs.rmSync(d, { recursive: true, force: true }); globalThis.fetch = real; }); return d; };

test('instalação pronta: conserta o que sumiu e não usa a rede quando está inteira', async (t) => {
  const root = pasta(t), rede = {};
  const por = (url, b) => { b = Buffer.from(b); rede[url] = b; return { url, sha1: crypto.createHash('sha1').update(b).digest('hex'), size: b.length }; };
  const java = por('http://h/jm', JSON.stringify({ files: { [process.platform === 'win32' ? 'bin/javaw.exe' : 'bin/java']: { type: 'file', executable: true, downloads: { raw: por('http://h/java', 'java') } } } }));
  const publicar = (libs) => {
    const m = { id: '9.9', javaVersion: { component: 'j' }, assetIndex: { id: '1', ...por('http://h/ix', '{"objects":{}}') }, downloads: { client: por('http://h/c', 'client') },
      libraries: libs.map((n) => ({ name: `a:${n}:1`, downloads: { artifact: { path: n + '.jar', ...por('http://h/' + n, 'lib-' + n) } } })) };
    return { latest: {}, versions: [{ id: '9.9', releaseTime: '2024-01-01T00:00:00Z', ...por('http://h/meta', JSON.stringify(m)) }] };
  };
  let chamadas = 0;
  globalThis.fetch = async (u) => {
    chamadas++;
    if (u.endsWith('all.json')) return resp(Object.fromEntries(['linux', 'windows-x64', 'windows-arm64', 'mac-os', 'mac-os-arm64'].map((k) => [k, { j: [{ manifest: { url: java.url } }] }])));
    return rede[u] ? new Response(rede[u]) : new Response('', { status: 404 });
  };
  const e = new Engine(root); e.manifest = publicar(['a']);
  const tem = (...p) => fs.existsSync(path.join(root, ...p));
  await e.install('9.9');
  chamadas = 0; await e.install('9.9'); assert.equal(chamadas, 0);
  fs.rmSync(path.join(root, 'libraries/a.jar')); fs.rmSync(e.javaBin('j'));
  await e.install('9.9'); assert.ok(tem('libraries/a.jar') && fs.existsSync(e.javaBin('j')));
  e.manifest = publicar(['a', 'b']);
  await e.install('9.9'); assert.ok(tem('libraries/b.jar'));
  // Marca vazia, das versões anteriores do launcher.
  fs.writeFileSync(path.join(root, 'prontas/9.9'), ''); chamadas = 0;
  await e.install('9.9'); assert.equal(chamadas, 0);
});

test('uma falha impede downloads novos', async () => {
  let n = 0;
  await assert.rejects(pool([...Array(40).keys()], 4, async (i) => { await new Promise((r) => setTimeout(r, 2)); if (!i) throw new Error('x'); n++; }), /x/);
  const antes = n; await new Promise((r) => setTimeout(r, 60));
  assert.equal(n, antes); assert.ok(n < 8);
});

test('registro não guarda a chave da conta', async (t) => {
  const f = path.join(pasta(t), 'log'), jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abc-DEF_123';
  const texto = `Olá (Session ID is token:${jwt}:uuid) fim ${jwt}\nlinha normal`;
  fs.writeFileSync(f, texto); await scrubLog(f);
  const novo = fs.readFileSync(f, 'utf8');
  assert.ok(!novo.includes('eyJ') && novo.startsWith('Olá') && novo.endsWith('linha normal') && novo.includes(':uuid)'));
  assert.equal(novo.length, texto.length);
  await scrubLog(f + '-nao-existe');
});

test('conta: serviço fora do ar deixa jogar, recusa de verdade barra', async (t) => {
  t.after(() => { globalThis.fetch = real; });
  const s = { expires: 0, clientId: 'c', refresh: 'r', name: 'Ana', token: 't' };
  const ms = (f) => async (u) => (u.includes('microsoftonline') ? resp({ access_token: 'a', refresh_token: 'novo' }) : f(u));
  const bom = { Token: 'x', access_token: 'z', expires_in: 1, DisplayClaims: { xui: [{ uhs: 'h' }] } };
  const joga = async (f) => { globalThis.fetch = f; assert.equal((await auth.refresh(s)).name, 'Ana'); };
  await joga(async () => { throw new TypeError('fetch failed'); });
  await joga(async () => resp({}, 503));
  await joga(async () => new Response('<html>', { status: 502 }));
  await joga(ms(() => resp({}, 503)));
  await joga(ms(() => { throw new TypeError('fetch failed'); }));
  await joga(ms((u) => (u.includes('profile') ? resp({}, 429) : resp(bom))));
  const barra = async (f, m) => { globalThis.fetch = f; await assert.rejects(auth.refresh(s), m); };
  await barra(async () => resp({ error: 'invalid_grant' }, 400), /expirou/);
  await barra(ms((u) => (u.includes('profile') ? resp({}, 404) : resp(bom))), /não tem o Minecraft/);
  await barra(ms((u) => (u.includes('login_with_xbox') ? resp({}, 403) : resp(bom))), /não liberou/);
  await barra(ms(() => resp({ XErr: 2148916238 }, 401)), /Xbox|menor/);
});

test('código de login sobrevive a uma queda de rede, e pedido malformado não derruba o servidor local', async (t) => {
  t.after(() => { globalThis.fetch = real; });
  let n = 0;
  globalThis.fetch = async () => { if (!n++) throw new TypeError('fetch failed'); return resp({ access_token: 'ok' }); };
  assert.equal((await auth.waitForCode('c', { interval: 0.01, expires_in: 5 }, new AbortController().signal)).access_token, 'ok');
  const c = new AbortController(); let linha;
  await assert.rejects(auth.browserLogin('c', (u) => new Promise((ok) => {
    const s = net.connect(new URL(new URL(u).searchParams.get('redirect_uri')).port, '127.0.0.1', () => s.write('GET // HTTP/1.1\r\nHost: x\r\n\r\n'));
    s.once('data', (d) => { linha = String(d).split('\r\n')[0]; s.destroy(); c.abort(new Error('cancelado')); ok(); });
  }), c.signal), /cancelado/);
  assert.match(linha, /404/);
});

test('pacote PVP: mod desligado continua desligado ao ser atualizado', async (t) => {
  const root = pasta(t), e = new Engine(root), m = new Mods(e), b = Buffer.from('novo');
  PVP.teste = { loader: 'fabric', version: '1', files: [{ slug: 'um', name: 'um-2.jar', url: 'http://h/um', size: 4, sha1: crypto.createHash('sha1').update(b).digest('hex') }, { slug: 'dois', name: 'dois-2.jar', url: 'http://h/dois', size: 4 }] };
  t.after(() => { delete PVP.teste; });
  globalThis.fetch = async () => new Response(b);
  const gameDir = m.gameDir('teste', 'pvp'), mods = path.join(gameDir, 'mods');
  const original = m.install; m.install = async (mc, kind, ...r) => (kind === 'pvp' ? original.call(m, mc, kind, ...r) : { gameDir });
  fs.mkdirSync(mods, { recursive: true }); fs.mkdirSync(path.join(root, 'mods-prontas'));
  for (const f of ['um-1.jar.disabled', 'dois-1.jar', 'meu.jar']) fs.writeFileSync(path.join(mods, f), 'x');
  fs.writeFileSync(m.mark('teste', 'pvp'), JSON.stringify({ files: [{ slug: 'um', name: 'um-1.jar' }, { slug: 'dois', name: 'dois-1.jar' }] }));
  await m.install('teste', 'pvp', () => {});
  assert.deepEqual(fs.readdirSync(mods).sort(), ['dois-2.jar', 'meu.jar', 'um-2.jar.disabled']);
});
