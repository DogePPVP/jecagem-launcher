'use strict';
// Gera src/pvp.json com a versão mais nova de cada mod dos pacotes PVP. Rode e teste o jogo antes de publicar:
//   node ferramentas/pvp.js
const fs = require('node:fs');
const path = require('node:path');

const COMUNS = ['evergreenhud', 'vanillahud', 'crosshair', 'polysprint', 'animations', 'hitbox', 'damagetint', 'polyblur', 'overflowparticles', 'polynametag', 'chatting'];
const PACOTES = {
  '1.8.9': { loader: 'forge', mods: ['patcher', 'keystrokes', 'crashpatch', ...COMUNS] },
  '26.4.1': { loader: 'fabric', mods: ['fabric-api', 'sodium', 'lithium', 'ferrite-core', 'immediatelyfast', 'entityculling', 'modmenu', 'zoomify', ...COMUNS] },
};

async function api(p) {
  const r = await fetch('https://api.modrinth.com/v2/' + p, { headers: { 'User-Agent': 'jecagem-launcher' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${p}`);
  return r.json();
}

async function versaoDoLoader(mc, loader) {
  const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status} em ${u}`); return r.json(); };
  if (loader === 'fabric') return (await json('https://meta.fabricmc.net/v2/versions/loader')).find((l) => l.stable).version;
  const { promos } = await json('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json');
  return promos[mc + '-recommended'] || promos[mc + '-latest'];
}

async function resolver(mc, { loader, mods }) {
  const fila = [...mods], vistos = new Set(), files = [];
  while (fila.length) {
    const p = await api('project/' + fila.shift());
    if (vistos.has(p.id)) continue;
    vistos.add(p.id);
    const vs = await api(`project/${p.id}/version?game_versions=${encodeURIComponent(JSON.stringify([mc]))}&loaders=${encodeURIComponent(JSON.stringify([loader]))}`);
    const v = vs.find((x) => x.version_type === 'release') || vs[0];
    if (!v) { console.warn(`${mc}: ${p.slug} não tem versão e ficou de fora. Confira no jogo se algum mod depende dele`); continue; }
    const f = v.files.find((x) => x.primary) || v.files[0];
    files.push({ slug: p.slug, title: p.title, name: f.filename, url: f.url, sha1: f.hashes.sha1, size: f.size });
    fila.push(...v.dependencies.filter((d) => d.dependency_type === 'required' && d.project_id).map((d) => d.project_id));
  }
  return { loader, version: await versaoDoLoader(mc, loader), files: files.sort((a, b) => a.slug.localeCompare(b.slug)) };
}

(async () => {
  const out = Object.fromEntries(await Promise.all(Object.entries(PACOTES).map(async ([mc, p]) => [mc, await resolver(mc, p)])));
  fs.writeFileSync(path.join(__dirname, '../src/pvp.json'), JSON.stringify(out, null, 1) + '\n');
  for (const [mc, p] of Object.entries(out)) console.log(mc, p.loader, p.files.length, 'mods', (p.files.reduce((s, f) => s + f.size, 0) / 1e6).toFixed(0) + ' MB\n ', p.files.map((f) => f.name).join('\n  '));
})();
