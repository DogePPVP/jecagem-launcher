'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { PVP, NAMES } = require('../src/mods');

test('pacotes PVP só apontam para arquivos verificáveis do Modrinth', () => {
  assert.deepEqual(Object.keys(PVP), ['1.8.9', '26.4.1']);
  for (const [mc, p] of Object.entries(PVP)) {
    assert.ok(NAMES[p.loader], mc);
    assert.equal(new Set(p.files.map((f) => f.name)).size, p.files.length);
    for (const f of p.files) {
      assert.match(f.url, /^https:\/\/cdn\.modrinth\.com\//);
      assert.match(f.sha1, /^[0-9a-f]{40}$/);
      assert.match(f.name, /^[^/\\]+\.jar$/);
      assert.ok(f.size > 0);
    }
  }
});

test('Forge antigo sem conta avisa em vez de abrir o jogo', () => {
  const e = new (require('../src/engine').Engine)('/tmp/jecagem-teste');
  const meta = (mc) => ({ id: mc + '-forge', mc, releaseTime: '2015-12-03T09:24:39+00:00', libraries: [], assetIndex: { id: '1.8' }, mainClass: 'X', minecraftArguments: '--username ${auth_player_name}' });
  for (const mc of ['1.7.10', '1.8.9', '1.12.2']) assert.throws(() => e.command(meta(mc), null, { memory: 1024 }), /conta Microsoft/);
  for (const mc of ['1.13.2', '1.21.1', '26.4.1']) assert.ok(e.command(meta(mc), null, { memory: 1024 }).args.includes('--demo'));
  assert.ok(!e.command(meta('1.8.9'), { name: 'a', uuid: 'b', token: 'c' }, { memory: 1024 }).args.includes('--demo'));
});
