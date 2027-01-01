'use strict';
// Telinha animada: uma ilha de cubos em 3D com as novidades da versão, desenhada em canvas simples para gastar pouco.
const Palco = (() => {
  const canvas = document.getElementById('palco'), g = canvas.getContext('2d');
  const parado = matchMedia('(prefers-reduced-motion: reduce)');
  const N = 9, MEIO = 4, QUADRO = 1000 / 30, FRENTE = -.42;
  const CLASSICO = { topo: '#8f7bff', terra: '#4a60c4', pedra: '#36438c', liquido: '#58b4ff', arvore: 'bola', tronco: '#584a8c', folhas: ['#c3a4ff'], enfeites: [['lanterna', '#f3f0ff', 2], ['cristal', '#a9c4ff', 2]], criaturas: [], clima: 'vagalume', corClima: ['#cfd9ff'] };
  // O quadro fica no meio da ilha, com a arte oficial dos dois lados.
  const Q = { de: 2, ate: 6, alto: 4.7, borda: .22, fundo: .14 };

  let itens = [], ordens = [], mapa = new Set(), tema = CLASSICO, particulas = [];
  let arte = null, artePronta = 0, nasceQuadro = 0, nascer = 0, progresso = null, mostrado = 1, decolar = 0, giro = FRENTE, embalo = 0, puxando = null;
  let antes = 0, rodando = false, visivel = true, W = 0, H = 0, K = 1;

  // Cada cor vira três tons: topo, lado claro e lado escuro.
  const memoria = new Map();
  function tons(cor, v = 1) {
    const chave = cor + v;
    if (!memoria.has(chave)) {
      const n = parseInt(cor.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255];
      memoria.set(chave, [1, .76, .56].map((f) => `rgb(${c.map((x) => Math.min(255, Math.round(x * f * v)))})`));
    }
    return memoria.get(chave);
  }

  function sorteio(id) {
    let s = 2166136261;
    for (const c of id) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Ordem de desenho das caixas de uma peça, de trás para a frente, para cada um dos quatro lados da câmera.
  function ordenar(caixas) {
    return [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([dx, dz]) => {
      const atras = (a, b) => (dx > 0 ? a[0] + a[3] <= b[0] + .001 : a[0] >= b[0] + b[3] - .001) || (dz > 0 ? a[2] + a[5] <= b[2] + .001 : a[2] >= b[2] + b[5] - .001) || a[1] + a[4] <= b[1] + .001;
      const resto = [...caixas], fila = [];
      while (resto.length) {
        let i = resto.findIndex((a) => resto.every((b) => a === b || !atras(b, a) || atras(a, b)));
        if (i < 0) i = 0;
        fila.push(...resto.splice(i, 1));
      }
      return fila;
    });
  }
  const virar = (caixas, v) => caixas.map(([x, y, z, l, a, f, c]) => { for (let i = 0; i < v; i++) [x, z, l, f] = [z, -x - l, f, l]; return [x, y, z, l, a, f, c]; });

  function gerar(id) {
    const r = sorteio(id), m = new Map();
    const por = (x, y, z, cor) => m.set(x + ',' + y + ',' + z, { x, y, z, cor: tons(cor, .95 + Math.floor(r() * 3) * .05) });
    const relevo = tema.relevo || 1.2 + r() * 1.2, canto = r() < .5 ? 1 : 7, cz = r() < .5 ? 1 : 7, raio = tema.lagoa || 1.5;
    const lx = 8 - canto, lz = cz, topo = new Map();
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
      const d = Math.hypot(x - MEIO, z - MEIO) + r() * .5;
      if (d > 4.9) continue;
      const meio = z === MEIO && x >= Q.de - 1 && x <= Q.ate + 1;
      const h = meio ? 0 : Math.max(0, Math.round(relevo - Math.hypot(x - canto, z - cz) * .8));
      const lago = !meio && h === 0 && Math.hypot(x - lx, z - lz) < raio;
      for (let y = -Math.round((5.1 - d) * .8); y <= h; y++) por(x, y, z, y === h ? (lago ? tema.liquido : tema.topo) : y > h - 2 ? tema.terra : tema.pedra);
      if (!lago && !meio && d < 4.5) topo.set(x + ',' + z, h);
    }
    // Árvores nas pontas, para não tampar o quadro; o resto se espalha na frente e atrás dele.
    const tirar = (serve) => {
      const livres = [...topo.keys()].filter((k) => serve(...k.split(',').map(Number)));
      if (!livres.length) return null;
      const k = livres[Math.floor(r() * livres.length)], [x, z] = k.split(',').map(Number), y = topo.get(k) + 1;
      topo.delete(k);
      return { x, y, z };
    };
    const folha = () => tema.folhas[Math.floor(r() * tema.folhas.length)];
    for (let n = 0; tema.arvore && n < 3; n++) {
      const p = tirar((x, z) => (n % 2 ? x >= 7 : x <= 1) && z > 1 && z < 7);
      if (!p) continue;
      const { x, y, z } = p, cor = folha(), alto = { bola: 2, pinheiro: 2, alamo: 2, cacto: 2 }[tema.arvore];
      for (let i = 0; i < alto; i++) por(x, y + i, z, tema.tronco);
      const copa = { bola: [[0, 2, 0], [1, 2, 0], [-1, 2, 0], [0, 2, 1], [0, 2, -1], [0, 3, 0]], pinheiro: [[0, 1, 1], [0, 1, -1], [1, 1, 0], [-1, 1, 0], [0, 2, 0], [0, 3, 0]], alamo: [[0, 1, 1], [0, 1, -1], [1, 1, 0], [-1, 1, 0], [0, 2, 0], [0, 2, 1], [0, 2, -1], [1, 2, 0], [-1, 2, 0], [0, 3, 0], [0, 4, 0]], cacto: [[0, 2, 0]] }[tema.arvore];
      for (const [a, b, c] of copa) if (x + a < Q.de || x + a > Q.ate) por(x + a, y + b, z + c, tema.arvore === 'bola' ? folha() : cor);
    }
    const livre = (p) => !m.has(p.x + ',' + p.y + ',' + p.z);
    const pecas = [];
    const peca = (caixas, lado, movimento) => {
      // Criaturas ficam maiores que a escala do jogo, para dar para ver bem quem é.
      const t = movimento ? 1.4 : 1, tamanho = caixas.map(([x, y, z, l, a, f, c]) => [x * t, y * t, z * t, l * t, a * t, f * t, c]);
      for (let i = 0; i < 8; i++) {
        const p = tirar((x, z) => (lado ? z > MEIO + 1 : z < MEIO - 1) && Math.abs(x - MEIO) < (movimento ? 3 : 4)) || tirar((x, z) => z !== MEIO);
        if (!p) return;
        if (!livre(p) || (movimento && pecas.some((o) => o.movimento && Math.hypot(o.x - p.x, o.z - p.z) < 2))) continue;
        pecas.push({ ...p, movimento, fase: r() * 6, ordem: ordenar(virar(tamanho, movimento ? (lado ? 0 : 2) : Math.floor(r() * 4))) });
        return;
      }
    };
    tema.criaturas.forEach(([caixas, movimento], i) => peca(caixas, i % 2 === 0, movimento));
    let lado = 0;
    for (const [tipo, cor, n] of tema.enfeites) for (let i = 0; i < n; i++) peca(Temas.enfeite(tipo, cor), lado++ % 2);

    const blocos = [...m.values()].sort((a, b) => a.y - b.y || Math.hypot(a.x - MEIO, a.z - MEIO) - Math.hypot(b.x - MEIO, b.z - MEIO));
    itens = [...blocos, ...pecas];
    itens.forEach((b, i) => { b.i = i / itens.length; });
    if (arte) for (let x = Q.de; x <= Q.ate; x++) itens.push({ x, y: 1, z: MEIO, quadro: true, i: .9 });
    // A ordem só depende do canto de onde se olha: fica pronta uma vez para cada um dos quatro.
    ordens = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([dx, dz]) => [...itens].sort((a, b) => (a.x - b.x) * dx + (a.z - b.z) * dz || a.y - b.y));
    particulas = Array.from({ length: 26 }, () => ({ x: (r() - .5) * 9, z: (r() - .5) * 9, f: r(), v: .6 + r() * .8, cor: tema.corClima[Math.floor(r() * tema.corClima.length)] }));
  }

  function face(x0, y0, x1, y1, x2, y2, x3, y3, cor) {
    g.fillStyle = g.strokeStyle = cor;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.closePath(); g.fill(); g.stroke();
  }

  function desenhar(t) {
    g.setTransform(K, 0, 0, K, 0, 0);
    g.clearRect(0, 0, W, H);
    const c = Math.cos(giro), s = Math.sin(giro), E = Math.min(W / 15, H / 12.2), sobe = decolar ** 3 * H * 1.1;
    const OX = W * .6, OY = H * .66 + Math.sin(t / 1400) * 4 - sobe;
    const PX = (x, z) => OX + (x * c - z * s) * E, PY = (x, y, z) => OY + (x * s + z * c) * E * .5 - y * E * .86;
    // Percorre de trás para a frente, conforme o lado que está virado para a tela.
    const dx = s > 0 ? 1 : -1, dz = c > 0 ? 1 : -1, canto = (dx > 0 ? 2 : 0) + (dz > 0 ? 1 : 0);

    const caixa = (x0, y0, z0, x1, y1, z1, cor, fx = true, fz = true, fy = true) => {
      if (fx) { const x = dx > 0 ? x1 : x0; face(PX(x, z0), PY(x, y0, z0), PX(x, z1), PY(x, y0, z1), PX(x, z1), PY(x, y1, z1), PX(x, z0), PY(x, y1, z0), cor[dx > 0 ? 2 : 1]); }
      if (fz) { const z = dz > 0 ? z1 : z0; face(PX(x0, z), PY(x0, y0, z), PX(x1, z), PY(x1, y0, z), PX(x1, z), PY(x1, y1, z), PX(x0, z), PY(x0, y1, z), cor[dz > 0 ? 1 : 2]); }
      if (fy) face(PX(x0, z0), PY(x0, y1, z0), PX(x1, z0), PY(x1, y1, z0), PX(x1, z1), PY(x1, y1, z1), PX(x0, z1), PY(x0, y1, z1), cor[0]);
    };
    // A arte é pintada em tiras, uma por bloco, para criaturas e árvores passarem na frente e atrás.
    const tira = (x, y0) => {
      const a = x - MEIO - .5, y1 = y0 + Q.alto, meia = (Q.ate - Q.de + 1) / 2;
      caixa(a, y0, -Q.fundo, a + 1, y1, Q.fundo, tons('#7a5430'));
      const e = Math.max(a, Q.borda - meia), d = Math.min(a + 1, meia - Q.borda), larg = 2 * (meia - Q.borda), z = dz * (Q.fundo + .01);
      const [de, ate] = dz > 0 ? [e, d] : [d, e], alto = y1 - Q.borda, baixo = y0 + Q.borda;
      const ox = PX(de, z), oy = PY(de, alto, z);
      g.save();
      g.transform(PX(ate, z) - ox, PY(ate, alto, z) - oy, 0, PY(de, baixo, z) - oy, ox, oy);
      g.fillStyle = '#10121f'; g.fillRect(0, 0, 1.02, 1);
      if (artePronta) {
        g.globalAlpha = Math.min(1, (t - artePronta) / 500);
        const iw = arte.naturalWidth, ih = arte.naturalHeight, u = (dz > 0 ? de + larg / 2 : larg / 2 - de) / larg;
        // Uma sobra de cada lado esconde a emenda entre as tiras.
        const sobra = .02, sw = Math.abs(ate - de) / larg * iw, i0 = Math.max(0, u * iw - sobra * sw), i1 = Math.min(iw, u * iw + sw * (1 + sobra));
        g.drawImage(arte, i0, 0, i1 - i0, ih, (i0 - u * iw) / sw, 0, (i1 - i0) / sw, 1);
        if (Math.abs(c) < .8) { g.globalAlpha = .4 * (1 - Math.abs(c) / .8); g.fillStyle = '#000'; g.fillRect(0, 0, 1, 1); }
      }
      g.restore();
    };

    mapa.clear();
    for (const b of itens) {
      const inicio = b.quadro ? Math.max(nasceQuadro, nascer + 700) : nascer + b.i * 900;
      const k = progresso === null ? Math.min(1, Math.max(0, (t - inicio) / 420)) : Math.min(1, Math.max(0, (mostrado * 1.04 - b.i) * 25));
      b.some = k <= 0; b.queda = (1 - k) ** 3 * 5;
      if (b.cor && b.queda < .005) mapa.add(b.x + ',' + b.y + ',' + b.z);
    }
    g.lineWidth = .7; g.lineJoin = 'round';
    for (const b of ordens[canto] || []) {
      if (b.some) continue;
      const x0 = b.x - MEIO - .5, z0 = b.z - MEIO - .5;
      let y0 = b.y + b.queda;
      if (b.quadro) tira(b.x, y0);
      else if (b.cor) {
        const tem = (x, y, z) => mapa.has((b.x + x) + ',' + (b.y + y) + ',' + (b.z + z));
        caixa(x0, y0, z0, x0 + 1, y0 + 1, z0 + 1, b.cor, !tem(dx, 0, 0), !tem(0, 0, dz), !tem(0, 1, 0));
      } else {
        const f = t / 1000 + b.fase;
        if (b.movimento === 'pula') y0 += Math.max(0, Math.sin(f * 2.6)) ** 2 * .45;
        if (b.movimento === 'voa') y0 += .9 + Math.sin(f * 1.5) * .3;
        const passo = b.movimento === 'anda' ? Math.sin(f * .8) * .22 : 0;
        for (const [x, y, z, l, a, p, cor] of b.ordem[canto]) caixa(x0 + .5 + x + passo, y0 + y, z0 + .5 + z, x0 + .5 + x + l + passo, y0 + y + a, z0 + .5 + z + p, tons(cor));
      }
    }
    if (progresso === null && !decolar) clima(t, PX, PY, E);
  }

  function clima(t, PX, PY, E) {
    const tipo = tema.clima, cai = tipo === 'neve' || tipo === 'folha';
    for (const p of particulas) {
      const f = (p.f + t / 1000 * .09 * p.v) % 1, y = cai ? 7 - f * 7 : tipo === 'bolha' ? .8 + f * 5 : 1.2 + p.f * 4 + Math.sin(t / 900 * p.v + p.f * 9) * .4;
      const v = tipo === 'vagalume' ? .5 : .7, x = p.x + Math.sin(t / 1100 * p.v + p.f * 20) * v, lado = E * (tipo === 'folha' ? .17 : .1);
      g.globalAlpha = (tipo === 'vagalume' ? .35 + .5 * Math.abs(Math.sin(t / 800 * p.v + p.f * 9)) : .85 * Math.min(1, f * 6, (1 - f) * 6)) * Math.min(1, Math.max(0, (t - nascer - 1200) / 600));
      g.fillStyle = p.cor;
      g.fillRect(PX(x, p.z) - lado / 2, PY(x, y, p.z) - lado / 2, lado, lado);
    }
    g.globalAlpha = 1;
  }

  function quadro(t) {
    if (!rodando) return;
    requestAnimationFrame(quadro);
    const dt = t - antes;
    if (dt < QUADRO - 2) return;
    antes = t;
    const seg = Math.min(.1, dt / 1000);
    if (!puxando) { giro += seg * (.2 + decolar * 7 + embalo); embalo *= .04 ** seg; }
    if (progresso !== null) mostrado += (progresso - mostrado) * Math.min(1, seg * 4);
    if (decolar && decolar < 1) decolar = Math.min(1, decolar + seg / 2.4);
    desenhar(t);
  }
  const foto = () => { if (!rodando && visivel && itens.length) desenhar(Math.max(nascer, nasceQuadro, artePronta) + 5000); };
  // Só anima com a telinha à vista e a janela em uso.
  function ajustar() {
    const deve = visivel && !document.hidden && document.hasFocus() && !parado.matches;
    if (deve && !rodando) { rodando = true; antes = performance.now(); requestAnimationFrame(quadro); }
    else if (!deve) { rodando = false; foto(); }
  }
  new ResizeObserver(() => {
    K = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W) return;
    canvas.width = W * K; canvas.height = H * K;
    foto();
  }).observe(canvas);
  for (const e of ['focus', 'blur']) addEventListener(e, ajustar);
  document.addEventListener('visibilitychange', ajustar);

  // Arrastar gira a ilha; ao soltar, ela continua no embalo.
  canvas.onpointerdown = (e) => { puxando = { x: e.clientX, t: e.timeStamp }; embalo = 0; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => {
    if (!puxando) return;
    const d = (puxando.x - e.clientX) * .01, dt = Math.max(8, e.timeStamp - puxando.t) / 1000;
    giro += d; embalo = Math.max(-6, Math.min(6, d / dt)); puxando = { x: e.clientX, t: e.timeStamp }; foto();
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => { if (puxando && e.timeStamp - puxando.t > 120) embalo = 0; puxando = null; };

  let atual = '';
  function trocarArte(url) {
    if ((arte?.src || '') === (url || '')) return;
    artePronta = 0; arte = null;
    if (!url) return;
    const nova = arte = new Image();
    nova.onload = () => { if (arte === nova) { artePronta = performance.now(); foto(); } };
    nova.onerror = () => { if (arte === nova) { arte = null; gerar(atual); foto(); } };
    nova.src = url;
  }
  return {
    versao(id, url) {
      atual = id; tema = Temas.achar(id) || CLASSICO; giro = FRENTE; embalo = 0;
      trocarArte(url); gerar(id); nascer = nasceQuadro = performance.now(); decolar = 0; ajustar();
    },
    // A arte pode chegar depois da ilha: o quadro cai no lugar sem remontar o resto.
    arte(url) { trocarArte(url); gerar(atual); nasceQuadro = performance.now(); foto(); },
    baixar(f) { if (progresso === null) mostrado = 0; progresso = f; if (!rodando && visivel) { mostrado = f; desenhar(performance.now()); } },
    lancar() { if (progresso !== null) { progresso = null; nascer = nasceQuadro = -1e5; } decolar = .01; },
    normal() { progresso = null; decolar = 0; nascer = performance.now(); ajustar(); },
    mostrar(v) { visivel = v; ajustar(); },
  };
})();
