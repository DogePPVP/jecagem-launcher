const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { browserLogin } = require('../src/auth');
const real = globalThis.fetch;

test('login pelo navegador: ignora resposta forjada, aceita a certa e usa PKCE', async (t) => {
  t.after(() => { globalThis.fetch = real; });
  let pedido, enviado;
  globalThis.fetch = async (url, o) => { enviado = o.body; return { ok: true, json: async () => ({ access_token: 'a' }) }; };
  const abrir = async (url) => {
    pedido = new URL(url).searchParams;
    const volta = pedido.get('redirect_uri');
    assert.equal((await real(volta + '/?code=ruim&state=outro')).status, 404);
    assert.equal((await real(volta + '/?code=bom&state=' + pedido.get('state'))).status, 200);
  };
  assert.deepEqual(await browserLogin('id', abrir, new AbortController().signal), { access_token: 'a' });
  assert.equal(enviado.get('code'), 'bom');
  assert.equal(enviado.get('redirect_uri'), pedido.get('redirect_uri'));
  assert.equal(pedido.get('code_challenge'), crypto.createHash('sha256').update(enviado.get('code_verifier')).digest('base64url'));
  await assert.rejects(real(pedido.get('redirect_uri')), 'o servidor local deve fechar no fim');
});
test('login pelo navegador: cancelar ou recusar encerra a espera', async () => {
  const c = new AbortController();
  await assert.rejects(browserLogin('id', async () => { setTimeout(() => c.abort(new Error('cancelado')), 20); }, c.signal), /cancelado/);
  const recusar = async (url) => { const q = new URL(url).searchParams; await real(q.get('redirect_uri') + '/?error=access_denied&state=' + q.get('state')); };
  await assert.rejects(browserLogin('id', recusar, new AbortController().signal), /cancelado/);
});
