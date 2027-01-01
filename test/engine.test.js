const test = require('node:test');
const assert = require('node:assert');
const { Engine, parseAddress, rulesAllow, inside } = require('../src/engine');
const e = new Engine('/tmp/mare-teste');
const meta = (x) => ({ id: 'x', type: 'release', releaseTime: '2020-01-01T00:00:00Z', libraries: [], mainClass: 'Main',
  assetIndex: { id: '1' }, minecraftArguments: '--username ${auth_player_name}', ...x });

test('sem conta, o jogo sempre abre como demo', () => {
  assert.ok(e.command(meta(), null, { memory: 2048 }).args.includes('--demo'));
  const novo = meta({ minecraftArguments: undefined, arguments: { jvm: [], game: ['--a'] } });
  assert.ok(e.command(novo, null, { memory: 2048 }).args.includes('--demo'));
});
test('sem conta, versão sem demo é recusada', () => {
  assert.throws(() => e.command(meta({ releaseTime: '2011-01-01T00:00:00Z' }), null, { memory: 2048 }), /não tem demo/);
});
test('com conta, não é demo e usa o nome do perfil', () => {
  const a = e.command(meta(), { name: 'Ana', uuid: 'u', token: 't' }, { memory: 3072 }).args;
  assert.ok(!a.includes('--demo') && a.includes('Ana') && a.includes('-Xmx3072M'));
});
test('regras de sistema e recursos', () => {
  assert.equal(rulesAllow([{ action: 'allow' }, { action: 'disallow', os: { name: 'nenhum' } }]), true);
  assert.equal(rulesAllow([{ action: 'allow', features: { is_demo_user: true } }], {}), false);
});
test('caminhos não saem da pasta', () => assert.throws(() => inside('/tmp/a', '../b')));

const conta = { name: 'Ana', uuid: 'u', token: 't' };
test('servidor: versões novas usam quick play, antigas usam --server', () => {
  const nova = meta({ minecraftArguments: undefined, arguments: { jvm: [], game: [{ rules: [{ action: 'allow', features: { is_quick_play_multiplayer: true } }], value: ['--quickPlayMultiplayer', '${quickPlayMultiplayer}'] }] } });
  assert.deepEqual(e.command(nova, conta, { memory: 2048, server: 'a.com:25570' }).args.slice(-2), ['--quickPlayMultiplayer', 'a.com:25570']);
  assert.ok(!e.command(nova, conta, { memory: 2048 }).args.includes('--quickPlayMultiplayer'));
  assert.deepEqual(e.command(meta(), conta, { memory: 2048, server: 'a.com' }).args.slice(-4), ['--server', 'a.com', '--port', '25565']);
});
test('servidor exige conta e endereço válido', () => {
  assert.throws(() => e.command(meta(), null, { memory: 2048, server: 'a.com' }), /demo não entra/);
  for (const ruim of ['', '--demo', 'a b', 'a.com:99999', 'http://a.com']) assert.throws(() => parseAddress(ruim));
  assert.equal(parseAddress(' 192.168.0.10:25565 ').port, 25565);
});
