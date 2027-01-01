'use strict';
// Telinha animada: uma ilha de cubos em 3D, desenhada em canvas simples para gastar pouco.
const Palco = (() => {
  const canvas = document.getElementById('palco'), g = canvas.getContext('2d');
  const parado = matchMedia('(prefers-reduced-motion: reduce)');
  const N = 9, MEIO = 4, QUADRO = 1000 / 30;
  // topo, lado claro, lado escuro
  const CORES = {
    grama: ['#8f7bff', '#5a4bd0', '#3b319c'], terra: ['#4156b8', '#33449b', '#232f75'], pedra: ['#2f3a7d', '#283168', '#1a2149'],
    agua: ['#58b4ff', '#2f7fe0', '#1f5bb0'], tronco: ['#584a8c', '#4a3d79', '#33295a'], folha: ['#c3a4ff', '#9470ea', '#6b48c2'], luz: ['#f3f0ff', '#cfd9ff', '#a6b6f5'],
  };
  let blocos = [], mapa = new Set(), nascer = 0, progresso = null, mostrado = 1, decolar = 0, giro = .7, antes = 0, rodando = false, visivel = true, W = 0, H = 0;

  function gerar(id) {
    let s = 2166136261;
    for (const c of id) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
    const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const m = new Map(), por = (x, y, z, t) => m.set(x + ',' + y + ',' + z, { x, y, z, t });
    const cx = 2 + r() * 4, cz = 2 + r() * 4, alto = 1.5 + r() * 2.2, lx = 2 + r() * 4, lz = 2 + r() * 4, topo = {};
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
      const d = Math.hypot(x - MEIO, z - MEIO) + r() * .5;
      if (d > 4.5) continue;
      const h = Math.max(0, Math.round(alto - Math.hypot(x - cx, z - cz) * .75));
      const lago = h === 0 && Math.hypot(x - lx, z - lz) < 1.5;
      for (let y = -Math.round((4.7 - d) * .8); y <= h; y++) por(x, y, z, y === h ? (lago ? 'agua' : 'grama') : y > h - 2 ? 'terra' : 'pedra');
      if (!lago && d < 3.7) topo[x + ',' + z] = h;
    }
    const livres = Object.keys(topo);
    for (let n = 0; n < 2 && livres.length; n++) {
      const [x, z] = livres.splice(Math.floor(r() * livres.length), 1)[0].split(',').map(Number), h = topo[x + ',' + z];
      for (let y = 1; y <= 2; y++) por(x, h + y, z, 'tronco');
      for (const [a, b, c] of [[0, 3, 0], [1, 3, 0], [-1, 3, 0], [0, 3, 1], [0, 3, -1], [0, 4, 0]]) por(x + a, h + b, z + c, 'folha');
    }
    if (livres.length) { const [x, z] = livres[Math.floor(r() * livres.length)].split(',').map(Number); por(x, topo[x + ',' + z] + 1, z, 'luz'); }
    blocos = [...m.values()].sort((a, b) => a.y - b.y || Math.hypot(a.x - MEIO, a.z - MEIO) - Math.hypot(b.x - MEIO, b.z - MEIO));
    blocos.forEach((b, i) => { b.i = i / m.size; });
  }

  function face(p, cor) {
    g.fillStyle = g.strokeStyle = cor;
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.lineTo(p[6], p[7]); g.closePath(); g.fill(); g.stroke();
  }

  function desenhar(t) {
    g.clearRect(0, 0, W, H);
    const c = Math.cos(giro), s = Math.sin(giro), E = Math.min(W / 17, H / 13.5), sobe = decolar ** 3 * H * 1.1;
    const OX = W * .56, OY = H * .6 + Math.sin(t / 1400) * 4 - sobe;
    const PX = (x, z) => OX + (x * c - z * s) * E, PY = (x, y, z) => OY + (x * s + z * c) * E * .5 - y * E * .86;
    // Percorre de trás para a frente, conforme o lado que está virado para a tela.
    const dx = s > 0 ? 1 : -1, dz = c > 0 ? 1 : -1;
    const vis = [];
    mapa.clear();
    for (const b of blocos) {
      const k = progresso === null ? Math.min(1, Math.max(0, (t - nascer - b.i * 900) / 420)) : Math.min(1, Math.max(0, (mostrado * 1.04 - b.i) * 25));
      if (k <= 0) continue;
      const q = (1 - k) ** 3;
      vis.push(b); b.queda = q * 5;
      if (q < .001) mapa.add(b.x + ',' + b.y + ',' + b.z);
    }
    vis.sort((a, b) => (a.x - b.x) * dx + (a.z - b.z) * dz || a.y - b.y);
    g.lineWidth = .7; g.lineJoin = 'round';
    for (const b of vis) {
      const x0 = b.x - MEIO - .5, z0 = b.z - MEIO - .5, y0 = b.y + b.queda, y1 = y0 + 1, x1 = x0 + 1, z1 = z0 + 1, cor = CORES[b.t];
      const tem = (x, y, z) => mapa.has((b.x + x) + ',' + (b.y + y) + ',' + (b.z + z));
      if (!tem(dx, 0, 0)) { const x = dx > 0 ? x1 : x0; face([PX(x, z0), PY(x, y0, z0), PX(x, z1), PY(x, y0, z1), PX(x, z1), PY(x, y1, z1), PX(x, z0), PY(x, y1, z0)], cor[dx > 0 ? 2 : 1]); }
      if (!tem(0, 0, dz)) { const z = dz > 0 ? z1 : z0; face([PX(x0, z), PY(x0, y0, z), PX(x1, z), PY(x1, y0, z), PX(x1, z), PY(x1, y1, z), PX(x0, z), PY(x0, y1, z)], cor[dz > 0 ? 1 : 2]); }
      if (!tem(0, 1, 0)) face([PX(x0, z0), PY(x0, y1, z0), PX(x1, z0), PY(x1, y1, z0), PX(x1, z1), PY(x1, y1, z1), PX(x0, z1), PY(x0, y1, z1)], cor[0]);
    }
  }

  function quadro(t) {
    if (!rodando) return;
    requestAnimationFrame(quadro);
    const dt = t - antes;
    if (dt < QUADRO - 2) return;
    antes = t;
    const seg = Math.min(.1, dt / 1000);
    giro += seg * (.16 + decolar * 7);
    if (progresso !== null) mostrado += (progresso - mostrado) * Math.min(1, seg * 4);
    if (decolar && decolar < 1) decolar = Math.min(1, decolar + seg / 2.4);
    desenhar(t);
  }
  // Só anima com a telinha à vista e a janela em uso.
  function ajustar() {
    const deve = visivel && !document.hidden && document.hasFocus() && !parado.matches;
    if (deve && !rodando) { rodando = true; antes = performance.now(); requestAnimationFrame(quadro); }
    else if (!deve) { rodando = false; if (visivel && blocos.length) desenhar(nascer + 5000); }
  }
  new ResizeObserver(() => {
    const k = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W) return;
    canvas.width = W * k; canvas.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
    if (!rodando && blocos.length) desenhar(nascer + 5000);
  }).observe(canvas);
  for (const e of ['focus', 'blur']) addEventListener(e, ajustar);
  document.addEventListener('visibilitychange', ajustar);

  return {
    versao(id) { gerar(id); nascer = performance.now(); decolar = 0; ajustar(); },
    baixar(f) { if (progresso === null) mostrado = 0; progresso = f; if (!rodando && visivel) { mostrado = f; desenhar(performance.now()); } },
    lancar() { if (progresso !== null) { progresso = null; nascer = -1e5; } decolar = .01; },
    normal() { progresso = null; decolar = 0; nascer = performance.now(); ajustar(); },
    mostrar(v) { visivel = v; ajustar(); },
  };
})();
