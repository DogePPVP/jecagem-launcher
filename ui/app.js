'use strict';
const $ = (id) => document.getElementById(id);
const raiz = document.documentElement;
const estado = { todas: [], artes: new Map(), v: null, mod: '', tipo: 'release', settings: {}, account: null, ocupado: false, pagina: 'jogar' };
raiz.dataset.tema = new URLSearchParams(location.search).get('tema') === 'nevoa' ? 'nevoa' : 'noite';

async function pedir(nome, arg) {
  const r = await window.mare[nome](arg);
  if (r.error) throw new Error(r.error);
  return r.value;
}
const marcar = (el, on, valor = 'true') => (on ? el.setAttribute('aria-current', valor) : el.removeAttribute('aria-current'));
const dataLonga = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });
const dataCurta = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' });
const quando = (f, v) => f.format(new Date(v.date));
const familia = (v) => (v.type.startsWith('old') ? 'old' : v.type);

// Páginas
const TITULOS = { jogar: 'Jogar', versoes: 'Versões', servidores: 'Servidores', conta: 'Conta', ajustes: 'Ajustes' };
async function abrir(nome) {
  estado.pagina = nome;
  for (const p of document.querySelectorAll('.pagina')) p.hidden = p.id !== 'p-' + nome;
  for (const b of document.querySelectorAll('[data-ir]')) marcar(b, b.dataset.ir === nome, 'page');
  guiar();
  $('titulo').textContent = TITULOS[nome];
  Palco.mostrar(nome === 'jogar');
  if (nome === 'versoes') { trocarTipo(estado.mod === 'pvp' ? 'pvp' : estado.v ? familia(estado.v) : 'release'); document.querySelector('.item[aria-current]')?.scrollIntoView({ block: 'center' }); }
  if (nome === 'conta' && !estado.entrando) { $('login-erro').textContent = ''; passo(estado.account ? 'dentro' : 'id'); }
  if (nome === 'servidores') { $('s-erro').textContent = ''; opcoesVersao(); listarServidores(await pedir('servers')); }
  if (nome === 'ajustes') { livre = await pedir('free'); notaMemoria(); }
}
function guiar() { document.querySelector('.guia').style.transform = `translateY(${document.querySelector('nav [aria-current]').offsetTop}px)`; }
addEventListener('resize', guiar);
for (const b of document.querySelectorAll('[data-ir]')) b.onclick = () => abrir(b.dataset.ir);
$('escolher').onclick = () => abrir(estado.pagina === 'versoes' ? 'jogar' : 'versoes');

// Versões
const MODS = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', pvp: 'PVP' };
const comMod = (id, mod) => id + (mod ? ' ' + MODS[mod] : '');
const pronta = (v, mod) => (mod ? v.mods.includes(mod) : v.installed);
function escolher(v, mod = '') {
  if (estado.ocupado || !v) return;
  const mudou = estado.v?.id !== v.id || estado.mod !== mod;
  estado.v = v; estado.mod = mod; rodape();
  if (mudou) { Palco.versao(v.id, estado.artes.get(v.id)); mostrarTema(v.id); pedir('save', { last: v.id, lastMod: mod }); }
}
function mostrarTema(id) {
  const t = Temas.achar(id), d = $('novidades');
  d.hidden = !t;
  document.querySelector('.palco').style.setProperty('--tom', t?.tom || '');
  if (!t) return;
  d.firstElementChild.textContent = t.nome;
  d.lastElementChild.replaceChildren(...t.novidades.map((n) => { const li = document.createElement('li'); li.textContent = n; return li; }));
}
// Aba PVP: versões prontas para combate, cada uma com seu pacote de mods.
const PVP = {
  '1.8.9': ['PVP clássico', 'Combate rápido, sem espera entre os golpes. É a versão usada na maioria dos servidores de PVP.', ['Teclas e CPS na tela', 'Armadura e poções na tela', 'Mira personalizada', 'Animações da 1.7', 'Hitbox colorida', 'Correr automático', 'Zoom', 'Mais FPS']],
  '26.4.1': ['PVP moderno', 'O combate atual do Minecraft, com os mesmos recursos e mais desempenho.', ['Teclas e CPS na tela', 'Armadura e poções na tela', 'Mira personalizada', 'Animações clássicas', 'Hitbox colorida', 'Correr automático', 'Zoom', 'Mais FPS']],
};
async function listarPvp() {
  const packs = await pedir('pvp');
  if (estado.tipo !== 'pvp') return;
  const cria = (tag, texto, classe) => { const e = document.createElement(tag); e.textContent = texto; if (classe) e.className = classe; return e; };
  const cartoes = packs.flatMap((p) => {
    const v = estado.todas.find((x) => x.id === p.mc);
    if (!v) return [];
    const [nome, texto, recursos] = PVP[p.mc] || ['PVP', '', []];
    const c = document.createElement('article'), lista = document.createElement('ul'), b = document.createElement('button');
    const escolhida = estado.v?.id === v.id && estado.mod === 'pvp';
    c.className = 'pvp'; marcar(c, escolhida);
    lista.append(...recursos.map((r) => cria('li', r)));
    b.className = 'principal'; b.textContent = escolhida ? 'Escolhida' : 'Escolher'; b.setAttribute('aria-label', `${b.textContent}: ${nome} ${p.mc}`);
    b.onclick = () => { escolher(v, 'pvp'); abrir('jogar'); };
    c.append(cria('small', nome), cria('h3', p.mc), cria('p', texto), lista, cria('small', `${p.loader} com ${p.count} mods, ${v.mods.includes('pvp') ? 'baixado' : mb(p.size) + ' MB'}`), b);
    return [c];
  });
  const nota = cria('p', 'No jogo, aperte Shift direito para ligar os mods, mudar de lugar e ajustar cada um. A 1.8.9 só abre com conta Microsoft. Alguns servidores proíbem certos mods, então confira as regras antes de jogar.', 'pvp-nota');
  $('lista').replaceChildren(...(cartoes.length ? [...cartoes, nota] : [cria('p', 'Conecte-se à internet para carregar as versões.')]));
}
function listar() {
  const pvp = estado.tipo === 'pvp';
  $('busca').hidden = pvp; $('lista').classList.toggle('cartoes', pvp);
  if (pvp) return listarPvp();
  const q = $('busca').value.trim().toLowerCase();
  const vs = estado.todas.filter((v) => familia(v) === estado.tipo && v.id.toLowerCase().includes(q));
  $('lista').replaceChildren(...vs.map((v) => {
    const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('em'), d = document.createElement('span');
    b.className = 'item'; n.textContent = v.id; t.textContent = [v.installed && 'Original', ...v.mods.map((m) => MODS[m])].filter(Boolean).join(', '); d.textContent = quando(dataCurta, v);
    marcar(b, v.id === estado.v?.id);
    b.append(n, t, d); b.setAttribute('aria-expanded', false); b.onclick = () => expandir(b, v);
    return b;
  }));
  if (!vs.length) { const p = document.createElement('p'); p.textContent = estado.todas.length ? 'Nenhuma versão encontrada. Tente outro número ou outra categoria.' : 'Conecte-se à internet para carregar as versões.'; $('lista').append(p); }
  $('lista').scrollTop = 0;
}
// Clicar numa versão abre as opções dela: original ou com modificações.
async function expandir(linha, v) {
  const aberta = document.querySelector('.opcoes');
  const fechar = aberta?.previousElementSibling === linha;
  aberta?.previousElementSibling.setAttribute('aria-expanded', false); aberta?.remove();
  if (fechar) return;
  linha.setAttribute('aria-expanded', true);
  const painel = document.createElement('div'); painel.className = 'opcoes';
  const opcao = (nome, detalhe, mod) => {
    const b = document.createElement('button'), n = document.createElement('b'), d = document.createElement('small');
    n.textContent = nome; d.textContent = detalhe; b.append(n, d);
    marcar(b, estado.v?.id === v.id && estado.mod === mod);
    b.onclick = () => { escolher(v, mod); abrir('jogar'); };
    return b;
  };
  const nota = document.createElement('p'); nota.textContent = 'Procurando modificações';
  painel.append(opcao('Original', v.installed ? 'Baixada' : 'Sem modificações', ''), nota);
  linha.after(painel); painel.scrollIntoView({ block: 'nearest' });
  try {
    const { options, failed } = await pedir('loaders', v.id);
    nota.before(...options.map((o) => opcao(o.name, o.version, o.kind)));
    nota.textContent = failed.length ? `Sem resposta de ${failed.join(' e ')}. Tente de novo mais tarde.` : options.length ? '' : 'Nenhuma modificação disponível para esta versão.';
    if (options.some((o) => o.kind === 'forge')) {
      const a = document.createElement('button'); a.className = 'apoio'; a.textContent = 'Apoiar o projeto Forge'; a.onclick = () => pedir('supportForge'); painel.append(a);
    }
  } catch (e) { nota.textContent = e.message; }
  painel.scrollIntoView({ block: 'nearest' });
}
function trocarTipo(tipo) {
  estado.tipo = tipo;
  for (const b of document.querySelectorAll('[data-tipo]')) b.setAttribute('aria-checked', b.dataset.tipo === tipo);
  listar();
}
for (const b of document.querySelectorAll('[data-tipo]')) b.onclick = () => trocarTipo(b.dataset.tipo);
$('busca').oninput = listar;

function rodape() {
  const v = estado.v, b = $('jogar');
  if (estado.ocupado || !v) return;
  $('nome').textContent = 'Minecraft ' + v.id;
  $('detalhe').textContent = estado.mod === 'pvp' ? 'Pacote PVP' : estado.mod ? 'Com ' + MODS[estado.mod] : quando(dataLonga, v);
  $('escolhida').textContent = comMod(v.id, estado.mod);
  // O Forge até a 1.12.2 não abre a demo.
  const forgeAntigo = estado.mod && /^1\.\d\b|^1\.1[0-2]\b/.test(v.id);
  const bloqueada = !estado.account && (!v.demo || forgeAntigo);
  b.disabled = bloqueada;
  $('estado').textContent = bloqueada ? (forgeAntigo ? 'Só com conta. ' : 'Sem demo. ') + 'Entre para jogar.' : '';
  const verbo = estado.account || bloqueada ? 'Jogar' : 'Jogar demo';
  $('jogar-texto').textContent = pronta(v, estado.mod) || bloqueada ? verbo : 'Baixar e ' + verbo.toLowerCase();
}

// Servidores
function opcoesVersao() {
  const vs = estado.todas.filter((v) => v.type === 'release');
  if (estado.v && !vs.includes(estado.v)) vs.unshift(estado.v);
  // Combinações com modificação aparecem depois de baixadas ou escolhidas.
  const op = (v, mod) => new Option(comMod(v.id, mod), v.id + '/' + mod, false, v === estado.v && mod === estado.mod);
  $('s-versao').replaceChildren(...vs.flatMap((v) => [op(v, ''), ...new Set([...v.mods, ...(v === estado.v && estado.mod ? [estado.mod] : [])])].map((x) => (typeof x === 'string' ? op(v, x) : x))));
}
function listarServidores(lista) {
  $('s-conta').hidden = !!estado.account;
  $('servidores').replaceChildren(...lista.map((s) => {
    const d = document.createElement('div'), n = document.createElement('b'), i = document.createElement('small'), t = document.createElement('div'), e = document.createElement('button'), r = document.createElement('button');
    d.className = 'servidor'; n.textContent = s.name; i.textContent = `${s.address}, versão ${comMod(s.version, s.mod)}`; t.append(n, i);
    r.className = 'leve'; r.textContent = 'Remover'; r.onclick = async () => listarServidores(await pedir('removeServer', s.id));
    e.className = 'principal'; e.textContent = 'Entrar'; e.disabled = !estado.account || estado.ocupado;
    e.onclick = () => {
      const v = estado.todas.find((x) => x.id === s.version);
      if (!v) return avisar('A versão ' + s.version + ' não está na lista. Remova o servidor e adicione de novo.');
      escolher(v, s.mod); jogar(s.id);
    };
    d.append(t, r, e);
    return d;
  }));
}
$('novo-servidor').onsubmit = async (ev) => {
  ev.preventDefault(); $('s-erro').textContent = '';
  try {
    listarServidores(await pedir('addServer', { name: $('s-nome').value, address: $('s-ip').value, version: $('s-versao').value.split('/')[0], mod: $('s-versao').value.split('/')[1] }));
    $('s-nome').value = $('s-ip').value = '';
  } catch (e) { $('s-erro').textContent = e.message; }
};

// Atualizações: notas oficiais da Mojang. Clicar escolhe a versão.
function mostrarNotas(notas) {
  estado.artes = new Map(notas.map((n) => [n.version, n.image]));
  if (estado.v) Palco.arte(estado.artes.get(estado.v.id));
  const itens = notas.filter((n) => n.release).map((n) => [n, estado.todas.find((v) => v.id === n.version)]).filter(([, v]) => v).slice(0, 3);
  document.querySelector('aside').hidden = !itens.length;
  $('p-jogar').style.gridTemplateColumns = itens.length ? '' : '1fr';
  $('notas').replaceChildren(...itens.map(([n, v]) => {
    const b = document.createElement('button'), i = new Image(), t = document.createElement('b'), d = document.createElement('small');
    b.className = 'nota'; i.alt = ''; i.onerror = () => i.remove(); i.src = n.image; t.textContent = v.id; d.textContent = quando(dataCurta, v);
    b.append(i, t, d); b.onclick = () => escolher(v);
    return b;
  }));
}

// Jogar
function avisar(msg, log) { $('aviso').hidden = !msg; $('aviso').firstElementChild.textContent = msg || ''; $('ver-log').hidden = !log; }
$('pasta-versao').onclick = () => estado.v && pedir('openVersion', { id: estado.v.id, mod: estado.mod });
$('fechar-aviso').onclick = () => avisar();
$('ver-log').onclick = () => pedir('openLog');
const cheio = (f) => { document.querySelector('#jogar i').style.transform = `scaleX(${f})`; };
function ocupar(on) {
  estado.ocupado = on;
  $('jogar').classList.toggle('ocupado', on); $('jogar').disabled = on; $('escolher').disabled = on;
  $('cancelar').hidden = !on; $('estado').textContent = ''; cheio(0);
  for (const b of document.querySelectorAll('.servidor .principal')) b.disabled = on || !estado.account;
}
async function jogar(servidor) {
  const v = estado.v;
  if (!v && !estado.todas.length) { avisar(); return carregar(); }
  if (!v || estado.ocupado) return;
  avisar(); ocupar(true); $('jogar-texto').textContent = 'Preparando'; abrir('jogar');
  try {
    const r = await pedir('play', { id: v.id, mod: estado.mod, server: servidor });
    if (r.started) { v.installed = true; if (estado.mod && !v.mods.includes(estado.mod)) v.mods.push(estado.mod); if (r.playing && !estado.settings.closeOnPlay) avisar('Minecraft ' + v.id + ' está aberto.'); if (r.playing && estado.settings.closeOnPlay) return; }
    if (r.busy) avisar('O jogo já está aberto.');
  } catch (e) { avisar(e.message, e.message.includes('registro')); }
  ocupar(false); rodape(); Palco.normal();
}
$('jogar').onclick = () => jogar();
$('cancelar').onclick = () => pedir('cancel');
// Ao fechar, o jogo devolve o launcher pronto para jogar de novo.
function fechou(code) {
  if (code) avisar('O jogo fechou com um erro. Veja o registro para saber o motivo.', true);
  else avisar();
  if (estado.ocupado) { ocupar(false); rodape(); Palco.normal(); }
}
const mb = (n) => Math.round(n / 1e6);
window.mare.on((e) => {
  if (e.type === 'versions') {
    if (!e.data) { if (!estado.ocupado && $('aviso').hidden) avisar('Sem conexão com a Mojang. As versões já baixadas continuam funcionando.'); return; }
    if (estado.ocupado) return;
    estado.todas = e.data.list;
    escolher(estado.todas.find((v) => v.id === estado.v?.id), estado.mod);
    if (estado.pagina === 'versoes') listar();
  }
  if (e.type === 'code') $('codigo').textContent = e.code;
  if (e.type === 'closed') fechou(e.code);
  if (e.type !== 'progress' || !estado.ocupado) return;
  if (e.phase === 'baixar' && e.total) {
    const f = Math.min(1, e.done / e.total);
    cheio(f); Palco.baixar(f);
    $('jogar-texto').textContent = `Baixando ${Math.floor(f * 100)}%`;
    $('estado').textContent = `${mb(e.done)} de ${mb(e.total)} MB`;
  }
  if (e.phase === 'mods') { $('jogar-texto').textContent = 'Instalando ' + e.name; $('estado').textContent = 'Pode levar um minuto'; cheio(1); Palco.baixar(1); }
  if (e.phase === 'finalizar') { $('jogar-texto').textContent = 'Finalizando'; $('estado').textContent = ''; cheio(1); Palco.baixar(1); }
  if (e.phase === 'abrir') { $('jogar-texto').textContent = 'Abrindo o jogo'; $('cancelar').hidden = true; cheio(1); Palco.lancar(); }
});

// Ajustes
let livre = 0;
function notaMemoria() {
  const v = +$('memoria').value, gb = (n) => (n / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' GB';
  $('memoria-valor').textContent = gb(v);
  const muito = v + 500 > livre;
  $('memoria-nota').textContent = muito ? `Há ${gb(livre)} disponíveis agora. Feche outros programas ou escolha menos.` : `Há ${gb(livre)} disponíveis agora.`;
  $('memoria-nota').classList.toggle('alerta', muito);
}
function aplicar(s) {
  Object.assign(estado, { settings: s.settings, account: s.account });
  raiz.dataset.tema = s.settings.theme;
  for (const b of document.querySelectorAll('[data-tema-op]')) b.setAttribute('aria-checked', b.dataset.temaOp === s.settings.theme);
  $('memoria').max = s.maxMemory; $('memoria').value = s.settings.memory; livre = s.freeMB; notaMemoria();
  $('fechar-jogar').checked = s.settings.closeOnPlay;
  $('entrar').disabled = $('entrar-codigo').disabled = !s.canLogin;
  $('login-texto').textContent = s.canLogin ? 'Entre com a conta que tem o Minecraft Java. A senha é digitada só na página da Microsoft.' : 'O login ainda não foi ativado neste launcher. Por enquanto, você pode jogar a demo oficial.';
  $('quem').textContent = s.account?.name || '';
  $('sem-chaveiro').hidden = !s.account || s.account.stored;
  rodape();
}
const salvar = async (p) => aplicar(await pedir('save', p));
$('memoria').oninput = notaMemoria;
$('memoria').onchange = () => salvar({ memory: +$('memoria').value });
$('fechar-jogar').onchange = (e) => salvar({ closeOnPlay: e.target.checked });
$('pasta').onclick = () => pedir('openFolder');
for (const b of document.querySelectorAll('[data-tema-op]')) b.onclick = () => {
  if (b.dataset.temaOp === estado.settings.theme) return;
  document.startViewTransition(() => salvar({ theme: b.dataset.temaOp }));
};

// Conta
function passo(nome) { for (const d of document.querySelectorAll('[data-passo]')) d.hidden = d.dataset.passo !== nome; }
async function entrar(pedido, tela) {
  const meu = estado.entrando = {};
  $('login-erro').textContent = ''; $('codigo').textContent = 'Gerando'; passo(tela);
  try { const s = await pedir(pedido); aplicar(s); if (estado.entrando === meu) passo('dentro'); }
  // Uma tentativa cancelada não mexe na tela da tentativa seguinte.
  catch (e) { if (estado.entrando === meu) { passo('id'); if (e.message !== 'cancelado') $('login-erro').textContent = e.message; } }
  if (estado.entrando === meu) estado.entrando = null;
}
function desistir() { estado.entrando = null; pedir('cancelLogin'); passo('id'); }
$('entrar').onclick = () => entrar('login', 'navegador');
$('entrar-codigo').onclick = () => entrar('loginCode', 'codigo');
$('desistir-navegador').onclick = desistir;
$('abrir-ms').onclick = () => pedir('openMicrosoft');
$('desistir').onclick = desistir;
$('sair').onclick = async () => { aplicar(await pedir('logout')); passo('id'); };
$('minimizar').onclick = () => pedir('minimize');
$('fechar').onclick = () => pedir('close');

async function iniciar() {
  const s = await pedir('state');
  aplicar(s);
  if (s.closed) fechou(s.closed.code);
  await document.fonts.ready;
  await abrir('jogar');
  document.body.classList.remove('abrindo');
  await carregar();
}
// Sem internet na primeira vez, o botão principal vira "Tentar de novo".
async function carregar() {
  const b = $('jogar');
  let v;
  b.disabled = true; $('nome').textContent = 'Carregando versões';
  try { v = await pedir('versions'); estado.todas = v.list; }
  catch (e) { $('nome').textContent = 'Versões indisponíveis'; $('jogar-texto').textContent = 'Tentar de novo'; b.disabled = false; avisar(e.message); return; }
  if (estado.pagina === 'versoes') listar();
  escolher(v.list.find((x) => x.id === estado.settings.last) || v.list.find((x) => x.id === v.latest.release), estado.settings.lastMod);
  pedir('notes').then(mostrarNotas, () => mostrarNotas([]));
}
addEventListener('online', () => { if (!estado.todas.length && !$('jogar').disabled) { avisar(); carregar(); } });
iniciar();
