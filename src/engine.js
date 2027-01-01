'use strict';
// Motor do launcher: lista versões, baixa arquivos oficiais e monta o comando do jogo.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { spawn } = require('node:child_process');

// O padrão do Node (250 ms por endereço) falha em conexões mais lentas.
net.setDefaultAutoSelectFamilyAttemptTimeout?.(4000);

const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const JAVA_ALL = 'https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';
const ASSETS = 'https://resources.download.minecraft.net/';
const CONTENT = 'https://launchercontent.mojang.com';
const PARALLEL = 16;
// A demo oficial existe a partir da 1.3.1.
const DEMO_SINCE = Date.parse('2012-07-31T00:00:00Z');

const OS_NAME = { linux: 'linux', win32: 'windows', darwin: 'osx' }[process.platform];
const exists = (p) => fsp.access(p).then(() => true, () => false);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function javaPlatform() {
  if (process.platform === 'win32') return process.arch === 'arm64' ? 'windows-arm64' : 'windows-x64';
  if (process.platform === 'darwin') return process.arch === 'arm64' ? 'mac-os-arm64' : 'mac-os';
  return 'linux';
}

function rulesAllow(rules, features = {}) {
  if (!rules) return true;
  let ok = false;
  for (const r of rules) {
    let match = true;
    if (r.os) {
      if (r.os.name && r.os.name !== OS_NAME) match = false;
      if (r.os.arch === 'x86' && process.arch !== 'ia32') match = false;
      if (r.os.version && !new RegExp(r.os.version).test(os.release())) match = false;
    }
    if (r.features) for (const k in r.features) if (!!features[k] !== r.features[k]) match = false;
    if (match) ok = r.action === 'allow';
  }
  return ok;
}

// Impede que um caminho vindo da rede saia da pasta esperada.
function inside(root, rel) {
  const p = path.resolve(root, rel);
  if (p !== root && !p.startsWith(root + path.sep)) throw new Error('Caminho inválido: ' + rel);
  return p;
}

// Aceita "host" ou "host:porta" (domínio ou IPv4).
function parseAddress(text) {
  const m = /^([a-z0-9](?:[a-z0-9._-]*[a-z0-9])?)(?::(\d{1,5}))?$/i.exec(String(text).trim());
  const port = m?.[2] ? +m[2] : 25565;
  if (!m || port < 1 || port > 65535) throw new Error('Endereço inválido. Use algo como jogar.exemplo.com ou 192.168.0.10:25565.');
  return { host: m[1], port, text: m[2] ? `${m[1]}:${port}` : m[1] };
}

async function retry(fn, signal) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (signal?.aborted) throw signal.reason;
      if (i >= 3) throw e;
      await sleep(500 * 2 ** i);
    }
  }
}

function timed(signal, ms = 60000) {
  const t = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, t]) : t;
}

async function getJSON(url, signal) {
  return retry(async () => {
    const r = await fetch(url, { signal: timed(signal, 10000) });
    if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(url).host}`);
    return r.json();
  }, signal);
}

async function download(f, signal, onBytes) {
  await fsp.mkdir(path.dirname(f.dest), { recursive: true });
  const part = f.dest + '.part';
  await retry(async () => {
    let got = 0, timer;
    // O limite é de tempo parado, não do total: conexões lentas também terminam.
    const idle = new AbortController();
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => idle.abort(new DOMException('Tempo esgotado', 'TimeoutError')), 60000); };
    try {
      alive();
      const r = await fetch(f.url, { signal: signal ? AbortSignal.any([signal, idle.signal]) : idle.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(f.url).host}`);
      const hash = crypto.createHash('sha1');
      await pipeline(Readable.fromWeb(r.body), async function* (src) {
        for await (const c of src) { alive(); hash.update(c); got += c.length; onBytes(c.length); yield c; }
      }, fs.createWriteStream(part));
      if (f.sha1 && hash.digest('hex') !== f.sha1) throw new Error('Arquivo corrompido: ' + path.basename(f.dest));
      if (f.exec) await fsp.chmod(part, 0o755);
      await fsp.rename(part, f.dest);
    } catch (e) {
      onBytes(-got);
      await fsp.rm(part, { force: true });
      throw e;
    } finally { clearTimeout(timer); }
  }, signal);
}

// Depois de uma falha, não começa itens novos e espera os que já estavam em andamento.
async function pool(items, n, fn) {
  let i = 0, failed = false, error;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length && !failed) {
      try { await fn(items[i++]); } catch (e) { if (!failed) { failed = true; error = e; } }
    }
  }));
  if (failed) throw error;
}

// Uma falha cancela os outros downloads, para não continuarem em segundo plano.
async function downloadAll(files, n, signal, onBytes) {
  const stop = new AbortController();
  const sig = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  await pool(files, n, (f) => download(f, sig, onBytes).catch((e) => { stop.abort(e); throw e; }));
  signal?.throwIfAborted();
}

// Alguns jogos antigos escrevem a chave da conta no registro. Apaga no lugar, sem mudar o tamanho do arquivo.
async function scrubLog(file) {
  const h = await fsp.open(file, 'r+').catch(() => null);
  if (!h) return;
  try {
    const text = (await h.readFile()).toString('latin1');
    for (const m of text.matchAll(/(?<=token:)[^:\s)]{8,}|eyJ[\w-]{10,}\.[\w-]+\.[\w-]+/g)) await h.write(Buffer.alloc(m[0].length, '*'), 0, m[0].length, m.index);
  } finally { await h.close(); }
}

// Leitor de zip mínimo, só para extrair as bibliotecas nativas das versões antigas.
async function unzip(file, dest, exclude = []) {
  const b = await fsp.readFile(file);
  let e = b.length - 22;
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Zip inválido: ' + path.basename(file));
  let p = b.readUInt32LE(e + 16);
  for (let n = b.readUInt16LE(e + 10); n > 0; n--) {
    const method = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20);
    const nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32);
    const local = b.readUInt32LE(p + 42), name = b.toString('utf8', p + 46, p + 46 + nl);
    p += 46 + nl + xl + cl;
    if (name.endsWith('/') || exclude.some((x) => name.startsWith(x))) continue;
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(start, start + size);
    const out = inside(dest, name);
    await fsp.mkdir(path.dirname(out), { recursive: true });
    await fsp.writeFile(out, method === 8 ? zlib.inflateRawSync(raw) : raw);
  }
}

class Engine {
  // root guarda os arquivos do jogo; home guarda uma pasta por versão, com mundos, texturas e mods.
  constructor(root, home) {
    this.root = path.resolve(root);
    this.dir = (...p) => path.join(this.root, ...p);
    this.home = path.resolve(home || this.dir('Jecagem'));
  }

  versionDir(id, modName) { return inside(this.home, `Minecraft ${id}${modName ? ' ' + modName : ''}`); }

  async prepareDir(dir, modded) {
    for (const d of ['saves', 'resourcepacks', 'shaderpacks', 'screenshots', ...(modded ? ['mods'] : [])]) await fsp.mkdir(path.join(dir, d), { recursive: true });
    return dir;
  }

  // Com lista salva, responde na hora e atualiza por trás; onFresh recebe a lista nova ou null sem internet.
  async versions(onFresh) {
    const cached = await fsp.readFile(this.dir('versoes.json'), 'utf8').then(JSON.parse).catch(() => null);
    if (!cached) { this.manifest = await this.fetchManifest(); return this.publicList(); }
    this.manifest = cached;
    if (onFresh) {
      this.fetchManifest().then(async (m) => {
        const changed = m.versions.length !== cached.versions.length || m.latest.release !== cached.latest.release;
        this.manifest = m;
        if (changed) onFresh(await this.publicList());
      }, () => onFresh(null));
    }
    return this.publicList();
  }

  async fetchManifest() {
    const m = await getJSON(MANIFEST);
    await fsp.mkdir(this.root, { recursive: true });
    const f = this.dir('versoes.json');
    await fsp.writeFile(f + '.part', JSON.stringify(m));
    await fsp.rename(f + '.part', f);
    return m;
  }

  async publicList() {
    const ready = new Set(await fsp.readdir(this.dir('prontas')).catch(() => []));
    const modded = (await fsp.readdir(this.dir('mods-prontas')).catch(() => [])).map((f) => f.slice(0, -5));
    const { latest, versions } = this.manifest;
    return {
      latest,
      list: versions.map((v) => ({
        id: v.id, type: v.type, date: v.releaseTime,
        installed: ready.has(v.id), mods: modded.filter((m) => m.startsWith(v.id + '-')).map((m) => m.slice(v.id.length + 1)).filter((m) => /^[a-z]+$/.test(m)), demo: this.hasDemo(v),
      })),
    };
  }

  // Arte oficial de cada versão, guardada por 6 horas.
  async notes() {
    const f = this.dir('artes.json');
    const saved = await fsp.readFile(f, 'utf8').then(JSON.parse).catch(() => null);
    const age = Date.now() - ((await fsp.stat(f).catch(() => null))?.mtimeMs || 0);
    if (saved && age < 6 * 3600e3) return saved;
    try {
      const { entries } = await getJSON(CONTENT + '/v2/javaPatchNotes.json');
      const list = entries.filter((e) => e.image?.url)
        .map((e) => ({ version: e.version, release: e.type === 'release', image: new URL(e.image.url, CONTENT).href }));
      await fsp.mkdir(this.root, { recursive: true });
      await fsp.writeFile(f, JSON.stringify(list));
      return list;
    } catch (e) { if (saved) return saved; throw e; }
  }

  hasDemo(v) { return Date.parse(v.releaseTime) >= DEMO_SINCE; }

  async meta(id, signal) {
    if (!this.manifest) await this.versions();
    const v = this.manifest.versions.find((x) => x.id === id);
    if (!v) throw new Error('Versão desconhecida: ' + id);
    const file = this.dir('versions', id, id + '.json');
    const cached = await fsp.readFile(file).catch(() => null);
    if (cached && crypto.createHash('sha1').update(cached).digest('hex') === v.sha1) return JSON.parse(cached);
    try {
      await download({ url: v.url, sha1: v.sha1, dest: file }, signal, () => {});
    } catch (e) { if (!cached) throw e; return JSON.parse(cached); }
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  }

  libraries(meta) {
    const jars = [], natives = [];
    for (const l of meta.libraries) {
      if (!rulesAllow(l.rules)) continue;
      const add = (a, list, extra) => list.push({ url: a.url, sha1: a.sha1, size: a.size, dest: inside(this.dir('libraries'), a.path), ...extra });
      if (l.downloads?.artifact) add(l.downloads.artifact, jars);
      // Modificações descrevem bibliotecas só pelo nome, no formato Maven.
      if (!l.downloads) {
        const [name, ext = 'jar'] = l.name.split('@'), [g, a, v, c] = name.split(':');
        const rel = `${g.replaceAll('.', '/')}/${a}/${v}/${a}-${v}${c ? '-' + c : ''}.${ext}`;
        const base = (l.url || 'https://libraries.minecraft.net/').replace(/^http:/, 'https:').replace('files.minecraftforge.net/maven', 'maven.minecraftforge.net').replace(/\/?$/, '/');
        jars.push({ url: base + rel, sha1: l.sha1, size: l.size, dest: inside(this.dir('libraries'), rel) });
      }
      const key = l.natives?.[OS_NAME]?.replace('${arch}', '64');
      const nat = key && l.downloads?.classifiers?.[key];
      if (nat) add(nat, natives, { exclude: l.extract?.exclude });
    }
    return { jars, natives };
  }

  javaBin(component) {
    const base = this.dir('java', component);
    if (process.platform === 'darwin') return path.join(base, 'jre.bundle/Contents/Home/bin/java');
    return path.join(base, 'bin', process.platform === 'win32' ? 'javaw.exe' : 'java');
  }

  async javaFiles(component, signal) {
    const all = await getJSON(JAVA_ALL, signal);
    const rt = all[javaPlatform()]?.[component]?.[0];
    if (!rt) throw new Error('A Mojang não oferece o Java desta versão para o seu sistema.');
    const { files } = await getJSON(rt.manifest.url, signal);
    const base = this.dir('java', component), out = [], links = [];
    for (const [rel, f] of Object.entries(files)) {
      const dest = inside(base, rel);
      if (f.type === 'file') out.push({ ...f.downloads.raw, dest, exec: f.executable });
      else if (f.type === 'link') { inside(base, path.join(path.dirname(rel), f.target)); links.push({ dest, target: f.target }); }
    }
    return { out, links };
  }

  // Confere os arquivos essenciais, para consertar o que sumiu ou foi apagado pelo antivírus.
  async ready(id, meta, sha1) {
    const mark = await fsp.readFile(this.dir('prontas', id), 'utf8').catch(() => null);
    if (mark === null || (mark && mark !== sha1)) return false;
    const { jars, natives } = this.libraries(meta);
    const files = [...jars, ...natives, { dest: this.dir('versions', id, id + '.jar'), size: meta.downloads.client.size },
      { dest: this.dir('assets/indexes', meta.assetIndex.id + '.json') }, { dest: this.javaBin(meta.javaVersion?.component || 'jre-legacy') }];
    return this.intact(files);
  }

  async intact(files) {
    const ok = await Promise.all(files.map((f) => fsp.stat(f.dest).then((s) => !f.size || s.size === f.size, () => false)));
    return !ok.includes(false);
  }

  async install(id, onProgress = () => {}, signal) {
    const meta = await this.meta(id, signal);
    const mark = this.dir('prontas', id);
    const sha1 = crypto.createHash('sha1').update(await fsp.readFile(this.dir('versions', id, id + '.json'))).digest('hex');
    if (await this.ready(id, meta, sha1)) return meta;

    onProgress({ phase: 'preparar', done: 0, total: 0 });
    const files = [];
    const c = meta.downloads.client;
    files.push({ url: c.url, sha1: c.sha1, size: c.size, dest: this.dir('versions', id, id + '.jar') });
    const { jars, natives } = this.libraries(meta);
    files.push(...jars, ...natives);

    const log = meta.logging?.client?.file;
    if (log) files.push({ url: log.url, sha1: log.sha1, size: log.size, dest: inside(this.dir('assets/log_configs'), log.id) });

    const ix = meta.assetIndex;
    const ixFile = inside(this.dir('assets/indexes'), ix.id + '.json');
    await download({ url: ix.url, sha1: ix.sha1, dest: ixFile }, signal, () => {});
    const index = JSON.parse(await fsp.readFile(ixFile, 'utf8'));
    const objPath = (h) => inside(this.dir('assets/objects'), h.slice(0, 2) + '/' + h);
    for (const o of Object.values(index.objects)) {
      files.push({ url: ASSETS + o.hash.slice(0, 2) + '/' + o.hash, sha1: o.hash, size: o.size, dest: objPath(o.hash) });
    }

    const component = meta.javaVersion?.component || 'jre-legacy';
    const java = await this.javaFiles(component, signal);
    files.push(...java.out);

    const unique = [...new Map(files.map((f) => [f.dest, f])).values()];
    const missing = [];
    await pool(unique, 64, async (f) => {
      const st = await fsp.stat(f.dest).catch(() => null);
      if (!st || st.size !== f.size) missing.push(f);
    });
    const total = missing.reduce((s, f) => s + f.size, 0);
    const { bavail, bsize } = await fsp.statfs(this.root);
    if (bavail * bsize < total * 1.1) throw new Error(`Falta espaço em disco: são necessários ${Math.ceil(total / 1e6)} MB.`);

    let done = 0, last = 0;
    const tick = (n) => {
      done += n;
      const now = Date.now();
      if (now - last > 120) { last = now; onProgress({ phase: 'baixar', done, total }); }
    };
    // Arquivos grandes primeiro: aproveita melhor as conexões paralelas.
    missing.sort((a, b) => b.size - a.size);
    await downloadAll(missing, PARALLEL, signal, tick);
    onProgress({ phase: 'finalizar', done: total, total });

    for (const l of java.links) {
      await fsp.mkdir(path.dirname(l.dest), { recursive: true });
      await fsp.rm(l.dest, { force: true });
      await fsp.symlink(l.target, l.dest);
    }
    const natDir = this.dir('versions', id, 'natives');
    await fsp.mkdir(natDir, { recursive: true });
    for (const n of natives) await unzip(n.dest, natDir, n.exclude);

    if (index.virtual || index.map_to_resources) {
      const base = index.map_to_resources ? path.join(this.versionDir(id), 'resources') : this.dir('assets/virtual', ix.id);
      await pool(Object.entries(index.objects), 32, async ([rel, o]) => {
        const dest = inside(base, rel);
        await fsp.mkdir(path.dirname(dest), { recursive: true });
        await fsp.copyFile(objPath(o.hash), dest);
      });
    }
    await fsp.mkdir(path.dirname(mark), { recursive: true });
    await fsp.writeFile(mark, sha1);
    return meta;
  }

  // session: conta verificada { name, uuid, token, xuid, clientId } ou null, que abre somente a demo.
  command(meta, session, { memory, server }) {
    const demo = !session;
    if (demo && !this.hasDemo(meta)) throw new Error('Esta versão não tem demo. Entre com sua conta Microsoft para jogar.');
    // O Forge até a 1.12.2 se recusa a abrir em modo demo.
    if (demo && meta.mc && /^1\.\d\b|^1\.1[0-2]\b/.test(meta.mc)) throw new Error('O Forge desta versão não abre a demo. Entre com sua conta Microsoft para jogar.');
    if (demo && server) throw new Error('A demo não entra em servidores. Entre com sua conta Microsoft.');
    const join = server && parseAddress(server);
    const quick = !!join && JSON.stringify(meta.arguments?.game || '').includes('is_quick_play_multiplayer');
    const id = meta.id, natives = this.dir('versions', meta.mc || id, 'natives'), gameDir = meta.gameDir || this.versionDir(id);
    const virtual = this.dir('assets/virtual', meta.assetIndex.id);
    const vars = {
      auth_player_name: session?.name || 'Jogador',
      auth_uuid: session?.uuid || '0'.repeat(32),
      auth_access_token: session?.token || '0',
      auth_session: session ? `token:${session.token}:${session.uuid}` : '-',
      auth_xuid: session?.xuid || '0', clientid: session?.clientId || '0',
      user_type: 'msa', user_properties: '{}',
      version_name: id, version_type: meta.type,
      game_directory: gameDir, library_directory: this.dir('libraries'), classpath_separator: path.delimiter, assets_root: this.dir('assets'), assets_index_name: meta.assetIndex.id,
      game_assets: meta.assetIndex.id === 'pre-1.6' ? path.join(gameDir, 'resources') : virtual,
      natives_directory: natives, launcher_name: 'jecagem', launcher_version: '0.1.0',
      quickPlayMultiplayer: join?.text,
      classpath: [...new Set(this.libraries(meta).jars.map((j) => j.dest)), this.dir('versions', id, id + '.jar')].join(path.delimiter),
    };
    const fill = (s) => s.replace(/\$\{(\w+)\}/g, (all, k) => vars[k] ?? all);
    const expand = (list) => (list || []).flatMap((a) => {
      if (typeof a === 'string') return [a];
      return rulesAllow(a.rules, { is_demo_user: demo, is_quick_play_multiplayer: quick }) ? [].concat(a.value) : [];
    }).map(fill);

    const jvm = [`-Xmx${memory}M`, '-Xms512M', '-XX:+UseG1GC', '-XX:MaxGCPauseMillis=50'];
    if ((meta.javaVersion?.majorVersion || 8) >= 25) jvm.push('-XX:+UseCompactObjectHeaders');
    if (meta.arguments?.jvm) jvm.push(...expand(meta.arguments.jvm));
    else jvm.push(`-Djava.library.path=${natives}`, '-cp', vars.classpath);
    const lc = meta.logging?.client;
    if (lc) jvm.push(lc.argument.replace('${path}', this.dir('assets/log_configs', lc.file.id)));

    const game = meta.arguments?.game ? expand(meta.arguments.game) : meta.minecraftArguments.split(' ').map(fill);
    if (demo && !game.includes('--demo')) game.push('--demo');
    // Antes da 1.20, a entrada direta usava outros parâmetros.
    if (join && !quick) game.push('--server', join.host, '--port', String(join.port));
    return { bin: this.javaBin(meta.javaVersion?.component || 'jre-legacy'), args: [...jvm, meta.mainClass, ...game] };
  }

  async launch(meta, session, opts) {
    const { bin, args } = this.command(meta, session, opts);
    const cwd = await this.prepareDir(meta.gameDir || this.versionDir(meta.id), !!meta.gameDir);
    const logFile = this.dir('ultimo-jogo.log');
    const fd = fs.openSync(logFile, 'w');
    // Processo separado: o launcher pode fechar e liberar toda a memória.
    const child = spawn(bin, args, { cwd, detached: true, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    child.unref();
    return { child, logFile, logs: [logFile, path.join(cwd, 'logs', 'latest.log')] };
  }
}

module.exports = { Engine, parseAddress, rulesAllow, inside, unzip, getJSON, download, downloadAll, pool, scrubLog };
