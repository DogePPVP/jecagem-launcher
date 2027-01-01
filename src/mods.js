'use strict';
// Instala Fabric, Forge e NeoForge a partir das fontes oficiais de cada projeto.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { spawn } = require('node:child_process');
const { getJSON, download, pool, unzip, inside } = require('./engine');

const FABRIC = 'https://meta.fabricmc.net/v2/versions';
const FORGE = 'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json';
const FORGE_MAVEN = 'https://maven.minecraftforge.net/net/minecraftforge/forge';
const NEO = 'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge';
const NEO_MAVEN = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';
const NAMES = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge' };

// 21.1.269 -> 1.21.1; 26.4.1.9 -> 26.4.1; 26.4.0.3 -> 26.4
function neoToMc(v) {
  const n = v.split(/[-+]/)[0].split('.');
  const parts = n.length >= 4 ? n.slice(0, 3) : ['1', n[0], n[1]];
  if (parts[2] === '0') parts.pop();
  return parts.join('.');
}

const libKey = (name) => { const [g, a, , c] = name.split('@')[0].split(':'); return [g, a, c].join(':'); };

// Junta o arquivo da modificação com o da versão oficial.
function merge(parent, child, gameDir) {
  const own = new Set(child.libraries.map((l) => libKey(l.name)));
  return {
    ...parent, id: child.id, mc: parent.id, gameDir,
    mainClass: child.mainClass,
    minecraftArguments: child.minecraftArguments || parent.minecraftArguments,
    arguments: parent.arguments && {
      game: [...(parent.arguments.game || []), ...(child.arguments?.game || [])],
      jvm: [...(parent.arguments.jvm || []), ...(child.arguments?.jvm || [])],
    },
    libraries: [...child.libraries.filter((l) => l.clientreq !== false), ...parent.libraries.filter((l) => !own.has(libKey(l.name)))],
  };
}

class Mods {
  constructor(engine) { this.engine = engine; this.cache = new Map(); this.jobs = new Map(); }

  // Responde com a lista guardada no PC e a renova por trás quando passa de uma hora.
  async list(name, url) {
    const f = this.engine.dir('listas', name + '.json');
    if (!this.cache.has(name)) {
      const data = await fsp.readFile(f, 'utf8').then(JSON.parse).catch(() => null);
      if (data) this.cache.set(name, { at: (await fsp.stat(f)).mtimeMs, data });
    }
    const hit = this.cache.get(name);
    if (hit && Date.now() - hit.at < 3600e3) return hit.data;
    let job = this.jobs.get(name);
    if (!job) {
      job = getJSON(url).then(async (data) => {
        this.cache.set(name, { at: Date.now(), data });
        await fsp.mkdir(path.dirname(f), { recursive: true });
        await fsp.writeFile(f + '.part', JSON.stringify(data));
        await fsp.rename(f + '.part', f);
        return data;
      }).finally(() => this.jobs.delete(name));
      this.jobs.set(name, job);
    }
    if (hit) { job.catch(() => {}); return hit.data; }
    return job;
  }

  // Um serviço fora do ar não esconde os outros.
  async options(mc) {
    const results = await Promise.allSettled([
      Promise.all([this.list('fg', FABRIC + '/game'), this.list('fl', FABRIC + '/loader')])
        .then(([g, l]) => g.some((x) => x.version === mc) && (l.find((x) => x.stable) || l[0]).version),
      this.list('forge', FORGE).then(({ promos }) => !/^1\.[1-6](\.|$)|^1\.7\.2$/.test(mc) && (promos[mc + '-recommended'] || promos[mc + '-latest'])),
      this.list('neo', NEO).then(({ versions }) => {
        const all = versions.filter((v) => !v.startsWith('0') && !v.includes('+') && neoToMc(v) === mc);
        return all.filter((v) => !v.includes('-')).pop() || all.pop();
      }),
    ]);
    const out = [];
    for (const [i, kind] of Object.keys(NAMES).entries()) {
      const r = results[i], saved = await this.saved(mc, kind);
      const version = saved?.version || (r.status === 'fulfilled' && r.value);
      if (version) out.push({ kind, name: NAMES[kind], version, installed: !!saved });
    }
    return { options: out, failed: results.map((r, i) => r.status === 'rejected' && Object.values(NAMES)[i]).filter(Boolean) };
  }

  key(mc, kind) { return `${mc}-${kind}`; }
  mark(mc, kind) { return this.engine.dir('mods-prontas', this.key(mc, kind) + '.json'); }
  saved(mc, kind) { return fsp.readFile(this.mark(mc, kind), 'utf8').then(JSON.parse).catch(() => null); }
  // Cada combinação tem sua pasta, para mods de versões diferentes não se misturarem.
  gameDir(mc, kind) { return this.engine.versionDir(mc, NAMES[kind]); }

  async install(mc, kind, onProgress, signal) {
    if (!NAMES[kind]) throw new Error('Modificação desconhecida.');
    const parent = await this.engine.install(mc, onProgress, signal);
    const gameDir = this.gameDir(mc, kind);
    await this.engine.prepareDir(gameDir, true);
    const readChild = async (id) => JSON.parse(await fsp.readFile(this.engine.dir('versions', id, id + '.json'), 'utf8'));
    const saved = await this.saved(mc, kind);
    if (saved) return merge(parent, await readChild(saved.id), gameDir);

    onProgress({ phase: 'mods', name: NAMES[kind] });
    const { options } = await this.options(mc);
    const version = options.find((o) => o.kind === kind)?.version;
    if (!version) throw new Error(`${NAMES[kind]} não está disponível para a ${mc} agora.`);
    const id = kind === 'fabric' ? await this.fabric(mc, version, signal) : await this.forge(mc, kind, version, parent, signal);

    const meta = merge(parent, await readChild(id), gameDir);
    const missing = [];
    for (const f of this.engine.libraries(meta).jars) {
      if (!await fsp.access(f.dest).then(() => true, () => false)) missing.push(f);
    }
    const lost = missing.find((f) => !f.url);
    if (lost) throw new Error(`A instalação do ${NAMES[kind]} ficou incompleta. Tente de novo.`);
    await pool(missing, 12, (f) => download(f, signal, () => {}));

    // O Forge identifica o jogo pelo nome do arquivo, que precisa ser o do perfil.
    const jar = this.engine.dir('versions', id, id + '.jar');
    await fsp.rm(jar, { force: true });
    await fsp.copyFile(this.engine.dir('versions', mc, mc + '.jar'), jar);
    signal?.throwIfAborted();
    await fsp.mkdir(path.dirname(this.mark(mc, kind)), { recursive: true });
    await fsp.writeFile(this.mark(mc, kind), JSON.stringify({ id, version }));
    return meta;
  }

  async writeVersion(json) {
    const f = inside(this.engine.dir('versions'), json.id + '/' + json.id + '.json');
    await fsp.mkdir(path.dirname(f), { recursive: true });
    await fsp.writeFile(f, JSON.stringify(json));
    return json.id;
  }

  async fabric(mc, version, signal) {
    return this.writeVersion(await getJSON(`${FABRIC}/loader/${encodeURIComponent(mc)}/${version}/profile/json`, signal));
  }

  async forge(mc, kind, version, parent, signal) {
    const tmp = this.engine.dir('instalador');
    await fsp.rm(tmp, { recursive: true, force: true });
    const jar = path.join(tmp, 'instalador.jar');
    // Versões antigas do Forge repetem o número do Minecraft no fim do nome.
    const urls = kind === 'neoforge' ? [`${NEO_MAVEN}/${version}/neoforge-${version}-installer.jar`]
      : [`${mc}-${version}`, `${mc}-${version}-${mc}`].map((v) => `${FORGE_MAVEN}/${v}/forge-${v}-installer.jar`);
    try {
      let url;
      for (const u of urls) {
        const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(20000) });
        if (r.ok) { url = u; break; }
      }
      if (!url) throw new Error(`O instalador do ${NAMES[kind]} ${version} não foi encontrado.`);
      const sum = await fetch(url + '.sha1', { signal: AbortSignal.timeout(20000) });
      if (!sum.ok) throw new Error(`Não foi possível conferir o instalador do ${NAMES[kind]}. Tente de novo.`);
      await download({ url, sha1: (await sum.text()).trim().slice(0, 40), dest: jar }, signal, () => {});
      const x = path.join(tmp, 'conteudo');
      await unzip(jar, x);
      const profile = JSON.parse(await fsp.readFile(path.join(x, 'install_profile.json'), 'utf8'));

      if (profile.versionInfo) {
        const [g, a, v] = profile.install.path.split(':');
        const dest = inside(this.engine.dir('libraries'), `${g.replaceAll('.', '/')}/${a}/${v}/${a}-${v}.jar`);
        await fsp.mkdir(path.dirname(dest), { recursive: true });
        await fsp.copyFile(inside(x, profile.install.filePath), dest);
        return this.writeVersion(profile.versionInfo);
      }
      const id = JSON.parse(await fsp.readFile(path.join(x, 'version.json'), 'utf8')).id;
      const profiles = this.engine.dir('launcher_profiles.json');
      await fsp.writeFile(profiles, '{"profiles":{}}');
      await this.runInstaller(this.engine.javaBin(parent.javaVersion?.component || 'jre-legacy'), jar, tmp, signal);
      return id;
    } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
  }

  runInstaller(java, jar, cwd, signal) {
    return new Promise((resolve, reject) => {
      const log = fs.openSync(this.engine.dir('ultimo-instalador.log'), 'w');
      const p = spawn(java, ['-Xmx1024M', '-Djava.awt.headless=true', '-jar', jar, '--installClient', this.engine.root], { cwd, signal, stdio: ['ignore', log, log] });
      fs.closeSync(log);
      p.once('error', reject);
      p.once('exit', (code) => (code === 0 ? resolve() : reject(new Error('O instalador oficial falhou. Tente de novo em alguns minutos.'))));
    });
  }
}

module.exports = { Mods, merge, neoToMc, NAMES };
