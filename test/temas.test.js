const test = require('node:test');
const assert = require('node:assert');
const Temas = require('../ui/temas');
test('cada versão acha o tema da sua família', () => {
  const nome = (id) => Temas.achar(id)?.nome;
  assert.equal(nome('26.4.1'), 'Deep Freeze');
  assert.equal(nome('26.4-snapshot-1'), 'Deep Freeze');
  assert.equal(nome('1.21.10'), 'The Copper Age');
  assert.equal(nome('1.21.1'), 'Tricky Trials');
  assert.equal(nome('1.20'), 'Trails & Tales');
  for (const id of ['26.5', '1.8.9', '23w13a', 'b1.7.3']) assert.equal(Temas.achar(id), null);
});
test('temas têm tudo que a ilha precisa', () => {
  for (const [id, t] of Object.entries(Temas.TEMAS)) {
    for (const k of ['nome', 'tom', 'topo', 'terra', 'pedra', 'liquido', 'clima']) assert.ok(t[k], id + ' sem ' + k);
    assert.ok(t.novidades.length && t.corClima.length && (!t.arvore || t.folhas.length), id);
    const caixas = [...t.criaturas.flatMap(([c]) => c), ...t.enfeites.flatMap(([tipo, cor]) => Temas.enfeite(tipo, cor))];
    for (const c of caixas) assert.ok(c.length === 7 && c.slice(0, 6).every(Number.isFinite) && /^#[0-9a-f]{6}$/.test(c[6]), id + ' ' + c);
  }
});
