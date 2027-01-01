'use strict';
// Login oficial da Microsoft, pelo navegador ou por código, com verificação de posse do jogo.
const crypto = require('node:crypto');
const http = require('node:http');
const MS = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/';
const SCOPE = 'XboxLive.signin offline_access';

class AuthError extends Error {}
// Falha passageira do serviço, diferente de uma recusa.
const busy = (status) => status >= 500 || status === 429;
function refuse(message, status) { const e = new AuthError(message); e.busy = busy(status); return e; }

async function form(url, data) {
  const r = await fetch(url, { method: 'POST', body: new URLSearchParams(data), signal: AbortSignal.timeout(30000) });
  return { status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) };
}
async function call(url, { body, token } = {}) {
  const r = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  return { status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) };
}

const PAGE = (title, text) => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Jecagem</title>
<body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;font:16px sans-serif;background:#040408;color:#eef0fc"><h1>${title}</h1><p>${text}</p></body></html>`;

// Espera a resposta que o navegador entrega neste PC. "http://localhost" precisa estar cadastrado no portal da Microsoft.
async function listen(state) {
  let answer;
  const result = new Promise((resolve) => { answer = resolve; });
  const handle = (req, res) => {
    const u = URL.canParse(req.url, 'http://localhost') ? new URL(req.url, 'http://localhost') : new URL('http://localhost/invalido');
    const q = u.searchParams;
    // Só vale a resposta do pedido que este launcher fez; outras páginas não conseguem forjar.
    const ours = req.method === 'GET' && u.pathname === '/' && q.get('state') === state;
    const ok = ours && q.has('code');
    res.writeHead(ours ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', Connection: 'close' });
    res.end(ok ? PAGE('Tudo certo', 'Pode fechar esta aba e voltar ao Jecagem.') : PAGE('Login não concluído', 'Volte ao Jecagem e tente de novo.'));
    if (ours) answer({ code: q.get('code'), error: q.get('error') });
  };
  const open = (host, port) => new Promise((resolve, reject) => {
    const s = http.createServer(handle);
    s.once('error', reject);
    s.listen(port, host, () => resolve(s));
  });
  const servers = [await open('127.0.0.1', 0)];
  const { port } = servers[0].address();
  // Alguns navegadores abrem localhost por IPv6.
  await open('::1', port).then((s) => servers.push(s), () => {});
  return { redirect: `http://localhost:${port}`, result, close: () => servers.forEach((s) => s.close()) };
}

// Login pelo navegador: o PKCE garante que só quem fez o pedido consegue usar a resposta.
async function browserLogin(clientId, openPage, signal) {
  const verifier = crypto.randomBytes(32).toString('base64url'), state = crypto.randomBytes(16).toString('base64url');
  const server = await listen(state);
  try {
    signal.throwIfAborted();
    await openPage(MS + 'authorize?' + new URLSearchParams({
      client_id: clientId, response_type: 'code', response_mode: 'query', redirect_uri: server.redirect, scope: SCOPE, state,
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
    }));
    const { code, error } = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new AuthError('O login demorou demais. Tente de novo.')), 15 * 60000);
      const stop = () => { clearTimeout(timer); reject(signal.reason); };
      if (signal.aborted) return stop();
      signal.addEventListener('abort', stop, { once: true });
      server.result.then((r) => { clearTimeout(timer); signal.removeEventListener('abort', stop); resolve(r); });
    });
    if (error === 'access_denied') throw new Error('cancelado');
    if (!code) throw new AuthError('A Microsoft não concluiu o login. Tente de novo.');
    const { ok, body } = await form(MS + 'token', {
      client_id: clientId, code, redirect_uri: server.redirect, grant_type: 'authorization_code', code_verifier: verifier, scope: SCOPE,
    });
    if (!ok) throw new AuthError('A Microsoft não concluiu o login. Tente de novo.');
    return body;
  } finally { server.close(); }
}

async function startDeviceCode(clientId) {
  const { ok, body } = await form(MS + 'devicecode', { client_id: clientId, scope: SCOPE });
  if (!ok) throw new AuthError('A Microsoft recusou o ID do aplicativo. Confira o ID no arquivo config.json.');
  return body;
}

async function waitForCode(clientId, dc, signal) {
  let wait = dc.interval || 5;
  const end = Date.now() + dc.expires_in * 1000;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, wait * 1000));
    signal.throwIfAborted();
    const res = await form(MS + 'token', {
      client_id: clientId, device_code: dc.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }).catch(() => null);
    signal.throwIfAborted();
    // Uma queda rápida da internet não perde o código que a pessoa está digitando.
    if (!res || busy(res.status)) continue;
    const { ok, body } = res;
    if (ok) return body;
    if (body.error === 'slow_down') wait += 5;
    else if (body.error === 'authorization_declined') throw new AuthError('O login foi recusado na página da Microsoft.');
    else if (body.error !== 'authorization_pending') break;
  }
  throw new AuthError('O código expirou. Gere um novo para entrar.');
}

async function minecraftSession(clientId, ms) {
  const xbl = await call('https://user.auth.xboxlive.com/user/authenticate', { body: {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: 'd=' + ms.access_token },
    RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT' } });
  if (!xbl.ok) throw refuse('O Xbox Live não aceitou o login. Tente de novo.', xbl.status);
  const xsts = await call('https://xsts.auth.xboxlive.com/xsts/authorize', { body: {
    Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.body.Token] },
    RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT' } });
  if (!xsts.ok) {
    throw refuse({
      2148916233: 'Esta conta ainda não tem perfil no Xbox. Crie um em xbox.com e tente de novo.',
      2148916238: 'Conta de menor de idade: um adulto precisa adicioná-la a uma família Microsoft.',
    }[xsts.body.XErr] || 'O Xbox Live não liberou esta conta.', xsts.status);
  }
  const uhs = xsts.body.DisplayClaims.xui[0].uhs;
  const mc = await call('https://api.minecraftservices.com/authentication/login_with_xbox', {
    body: { identityToken: `XBL3.0 x=${uhs};${xsts.body.Token}` } });
  if (mc.status === 403) throw new AuthError('A Mojang ainda não liberou este ID de aplicativo para o login do Minecraft.');
  if (!mc.ok) throw refuse('O serviço do Minecraft não respondeu ao login. Tente mais tarde.', mc.status);
  const token = mc.body.access_token;
  const profile = await call('https://api.minecraftservices.com/minecraft/profile', { token });
  if (profile.status === 404) throw new AuthError('Esta conta não tem o Minecraft Java. A demo continua disponível.');
  if (!profile.ok) throw refuse('Não foi possível ler seu perfil do Minecraft. Tente mais tarde.', profile.status);
  return {
    name: profile.body.name, uuid: profile.body.id, token, clientId, xuid: '0',
    expires: Date.now() + mc.body.expires_in * 1000, refresh: ms.refresh_token,
  };
}

async function refresh(session) {
  if (session.expires > Date.now() + 300000) return session;
  let res;
  try {
    res = await form(MS + 'token', { client_id: session.clientId, refresh_token: session.refresh, grant_type: 'refresh_token', scope: SCOPE });
  } catch { return session; } // Sem internet: quem já comprovou a compra joga offline.
  if (busy(res.status)) return session;
  if (!res.ok) throw new AuthError('Seu login expirou. Entre de novo na conta Microsoft.');
  try { return await minecraftSession(session.clientId, res.body); }
  catch (e) {
    // Serviço fora do ar conta como ficar sem internet. Uma recusa de verdade continua barrando.
    if (e.busy || e.message === 'fetch failed' || e.name === 'TimeoutError') return { ...session, refresh: res.body.refresh_token || session.refresh };
    throw e;
  }
}

module.exports = { browserLogin, startDeviceCode, waitForCode, minecraftSession, refresh, AuthError };
