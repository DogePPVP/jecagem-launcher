const test = require('node:test');
const assert = require('node:assert');
const { merge, neoToMc } = require('../src/mods');
const { Engine } = require('../src/engine');
test('NeoForge: número da versão vira versão do Minecraft', () => {
  assert.deepEqual(['21.1.269', '21.0.10-beta', '26.4.1.9-beta', '26.4.0.3'].map(neoToMc), ['1.21.1', '1.21', '26.4.1', '26.4']);
});
test('modificação troca bibliotecas repetidas e continua demo sem conta', () => {
  const pai = { id: '1.20.1', type: 'release', releaseTime: '2023-06-12T00:00:00Z', mainClass: 'A', assetIndex: { id: '5' }, arguments: { game: ['g'], jvm: [] }, libraries: [{ name: 'org.a:asm:1' }, { name: 'org.b:x:1' }] };
  const m = merge(pai, { id: 'forge-1', mainClass: 'B', libraries: [{ name: 'org.a:asm:2' }], arguments: { game: ['f'], jvm: ['-Dl=${library_directory}'] } }, '/tmp/j');
  assert.deepEqual(m.libraries.map((l) => l.name), ['org.a:asm:2', 'org.b:x:1']);
  const { args } = new Engine('/tmp/mare-teste').command(m, null, { memory: 1024 });
  assert.ok(args.includes('--demo') && args.includes('B') && args.includes('-Dl=/tmp/mare-teste/libraries'));
});
