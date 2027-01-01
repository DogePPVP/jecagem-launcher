'use strict';
// Temas da ilha: o que cada versão trouxe de novo, em blocos, criaturas e clima.
// Versão sem tema usa a ilha clássica; a arte oficial aparece no quadro do mesmo jeito.
const Temas = (() => {
  // Criaturas e enfeites são listas de caixas [x, y, z, largura, altura, fundo, cor], com x e z a partir do centro do bloco.
  const olhos = (y, z, cor = '#15151c', d = .09) => [[-d - .07, y, z, .08, .08, .02, cor], [d - .01, y, z, .08, .08, .02, cor]];
  const quadrupede = (corpo, cabeca, perna = cabeca, alto = .25) => [
    ...[[-.24, -.34], [.1, -.34], [-.24, .12], [.1, .12]].map(([x, z]) => [x, 0, z, .14, alto, .14, perna]),
    [-.27, alto, -.4, .54, .4, .7, corpo], [-.19, alto + .2, .3, .38, .36, .18, cabeca], ...olhos(alto + .38, .48)];
  const bipede = (corpo, cabeca, perna, braco = cabeca, olho) => [
    [-.2, 0, -.1, .19, .6, .2, perna], [.01, 0, -.1, .19, .6, .2, perna], [-.22, .6, -.13, .44, .6, .26, corpo],
    [-.4, .62, -.1, .18, .58, .2, braco], [.22, .62, -.1, .18, .58, .2, braco], [-.2, 1.2, -.2, .4, .4, .4, cabeca], ...olhos(1.38, .2, olho)];
  const escala = (caixas, l, a = l) => caixas.map(([x, y, z, w, h, d, c]) => [x * l, y * a, z * l, w * l, h * a, d * l, c]);
  const cubo = (cor, olho, s) => [[-s / 2, 0, -s / 2, s, s, s, cor], ...olhos(s * .55, s / 2, olho, s * .22), [-.07, s * .28, s / 2, .14, .07, .02, olho]];

  const abelha = [[-.2, 0, -.3, .4, .36, .14, '#f2c03a'], [-.2, 0, -.16, .4, .36, .12, '#3a2a1c'], [-.2, 0, -.04, .4, .36, .12, '#f2c03a'], [-.2, 0, .08, .4, .36, .2, '#f2c03a'],
    ...olhos(.16, .28), [-.46, .37, -.14, .4, .03, .24, '#e6f3ff'], [.06, .37, -.14, .4, .03, .24, '#e6f3ff']];
  const ghast = [...[-.3, -.06, .18].flatMap((x) => [-.3, .16].map((z) => [x, 0, z, .12, .3, .12, '#dcdde6'])), [-.45, .3, -.45, .9, .8, .9, '#f2f2f7'],
    ...olhos(.7, .45, '#4a4a5c', .2), [-.14, .5, .45, .28, .06, .02, '#4a4a5c'], [-.47, 1.1, -.47, .94, .1, .94, '#d8743c']];
  const nautilo = [[-.3, 0, -.4, .6, .6, .7, '#d8825a'], [-.18, .08, .3, .36, .36, .2, '#f0d2b0'], ...olhos(.24, .5), [-.3, .6, -.25, .6, .14, .4, '#f3e6d6']];
  const breeze = [[-.14, 0, -.14, .28, .3, .28, '#9fb8ea'], [-.24, .36, -.24, .48, .26, .48, '#8aa4de'], [-.2, .72, -.2, .4, .36, .4, '#5a74c8'], ...olhos(.88, .2, '#ffffff')];
  const allay = [[-.14, 0, -.1, .28, .32, .2, '#3fb8f0'], [-.17, .32, -.17, .34, .32, .34, '#6ad0ff'], ...olhos(.46, .17), [-.46, .2, -.12, .3, .1, .03, '#c0f0ff'], [.16, .2, -.12, .3, .1, .03, '#c0f0ff']];
  const strider = [[-.2, 0, -.06, .12, .5, .12, '#8a3038'], [.08, 0, -.06, .12, .5, .12, '#8a3038'], [-.38, .5, -.38, .76, .62, .76, '#a83a44'], ...olhos(.84, .38, '#ffffff', .18)];
  const golfinho = [[-.26, .1, -.58, .52, .05, .16, '#8aa4bc'], [-.16, 0, -.42, .32, .3, .7, '#9ab4cc'], [-.06, .3, -.12, .12, .16, .16, '#8aa4bc'], [-.1, .02, .28, .2, .16, .16, '#b4cadc']];
  const cabra = quadrupede('#f0ede4', '#e0dccf', '#d0c8b8').concat([[-.14, .81, .32, .06, .2, .06, '#6a6058'], [.08, .81, .32, .06, .2, .06, '#6a6058']]);

  const ENFEITES = {
    cristal: (c) => [[-.3, 0, -.1, .16, .45, .16, c], [.16, 0, 0, .16, .38, .16, c], [-.06, 0, -.28, .14, .5, .14, c], [-.1, 0, -.1, .22, .85, .22, c]],
    espigao: (c) => [[-.36, 0, -.36, .72, .6, .72, c], [-.25, .6, -.25, .5, .7, .5, c], [-.13, 1.3, -.13, .26, .7, .26, c]],
    flor: (c) => [[-.03, 0, -.03, .06, .32, .06, '#4f8f3a'], [-.11, .32, -.11, .22, .16, .22, c]],
    arbusto: (c) => [[-.3, 0, -.25, .6, .35, .55, c], [-.15, .35, -.15, .35, .2, .3, c]],
    cogumelo: (c) => [[-.08, 0, -.08, .16, .3, .16, '#ece3d0'], [-.28, .3, -.28, .56, .2, .56, c]],
    fogueira: () => [[-.35, 0, -.28, .7, .13, .16, '#6b4a2c'], [-.35, 0, .12, .7, .13, .16, '#6b4a2c'], [-.17, .13, -.17, .34, .26, .34, '#ff8a1f'], [-.09, .39, -.09, .18, .24, .18, '#ffd34d']],
    bau: () => [[-.4, 0, -.36, .8, .46, .72, '#a86f28'], [-.4, .48, -.36, .8, .22, .72, '#bd8033'], [-.07, .38, .36, .14, .2, .06, '#d9dbe0']],
    lanterna: (c) => [[-.05, 0, -.05, .1, .7, .1, '#4b4f5c'], [-.16, .7, -.16, .32, .36, .32, c], [-.1, 1.06, -.1, .2, .07, .2, '#4b4f5c']],
    barraca: (c) => [[-.5, 0, -.48, 1, .34, .96, c], [-.5, .34, -.32, 1, .34, .64, c], [-.5, .68, -.15, 1, .28, .3, c]],
    casa: (c) => [[-.42, 0, -.42, .84, .8, .84, c], [-.12, 0, .42, .24, .5, .03, '#5b3b20'], [-.5, .8, -.5, 1, .2, 1, '#8c4a2f'], [-.34, 1, -.34, .68, .2, .68, '#8c4a2f'], [-.17, 1.2, -.17, .34, .17, .34, '#8c4a2f']],
    bloco: (c) => [[-.5, 0, -.5, 1, 1, 1, c]],
  };

  const campo = { topo: '#82bd4e', terra: '#8a5e3b', pedra: '#85878c', liquido: '#3f8be0', arvore: 'bola', tronco: '#6f4e2e', folhas: ['#4f9a3a', '#5aa843'] };
  // enfeites: [tipo, cor, quantos]. criaturas: [caixas, movimento].
  const TEMAS = {
    '26.4': { nome: 'Deep Freeze', novidades: ['Cavernas de gelo', 'Frostbite, o zumbi do gelo', 'Cristais e pingentes de gelo', 'Tijolos de neve'], tom: '#2f7fd0',
      topo: '#eaf5ff', terra: '#8dbdf0', pedra: '#cfd3d6', liquido: '#2a5ca8', enfeites: [['espigao', '#9fcbf5', 4], ['cristal', '#c9f2ff', 5]],
      criaturas: [1, 2].map(() => [bipede('#5f9fc4', '#9cc9dc', '#3b5f8a', '#9cc9dc', '#16324a'), 'anda']), clima: 'neve', corClima: ['#ffffff'] },
    '26.3': { nome: 'Wilderness Bound', novidades: ['Nova floresta de outono', 'Álamos coloridos', 'Acampamentos abandonados', 'Almofadas e cama de palha'], tom: '#b5602a',
      topo: '#8f8a3c', terra: '#7a5232', pedra: '#77746f', liquido: '#3f76b5', arvore: 'alamo', tronco: '#b9ad97', folhas: ['#e0772a', '#c8402c', '#eab23a'],
      enfeites: [['barraca', '#e9e6dc', 1], ['fogueira', '', 1], ['bau', '', 1], ['arbusto', '#b8392f', 3], ['cogumelo', '#d98a4a', 2]],
      criaturas: [[quadrupede('#d9792f', '#e88a3c', '#4a3020'), 'pula'], [quadrupede('#efece4', '#d8c3a8'), 'anda']], clima: 'folha', corClima: ['#e0772a', '#c8402c', '#eab23a'] },
    '26.2': { nome: 'Chaos Cubed', novidades: ['Cubo de enxofre', 'Cavernas de enxofre', 'Blocos de enxofre e cinábrio', 'Lista de amigos'], tom: '#8f8a2c',
      topo: '#e3dc8c', terra: '#a84a3a', pedra: '#7c3530', liquido: '#4fae7c', lagoa: 2.1, enfeites: [['espigao', '#ddd27a', 4], ['cristal', '#ece49a', 2]],
      criaturas: [.95, .55, .65].map((s) => [cubo('#e9e39b', '#3a3620', s), 'pula']), clima: 'bolha', corClima: ['#e8f08a', '#bfe07a'] },
    '26.1': { ...campo, nome: 'Tiny Takeover', novidades: ['Filhotes com visual novo', 'Dente-de-leão dourado', 'Coelhos com novas animações'], tom: '#4f9fe0',
      enfeites: [['flor', '#ffd23a', 5], ['flor', '#f4f4f4', 3], ['flor', '#e0506a', 2]],
      criaturas: [[escala(quadrupede('#3fa3c4', '#8fd0e0'), .8), 'pula'], [escala(quadrupede('#a87a4e', '#b98a5c', '#8a6038', .15), .8), 'pula'], [escala(quadrupede('#f0a0a4', '#f5b0b2', '#e0888e'), .8), 'pula'], [escala(quadrupede('#f2f0ea', '#e5d6c0'), .8), 'pula']],
      clima: 'vagalume', corClima: ['#ffe27a', '#ffffff'] },
    '1.21.11': { nome: 'Mounts of Mayhem', novidades: ['Náutilo, montaria do mar', 'Lanças', 'Cavalo-zumbi', 'Parched, o esqueleto do deserto'], tom: '#a8506a',
      topo: '#e6d5a0', terra: '#d2bd84', pedra: '#b9a46e', liquido: '#2f66b8', lagoa: 2.3, arvore: 'cacto', tronco: '#4c8a3c', folhas: ['#4c8a3c'], enfeites: [['arbusto', '#a8824a', 2]],
      criaturas: [[quadrupede('#4f7a4a', '#5d8c55', '#35533a', .45), 'anda'], [bipede('#cbbf9a', '#e0d6b4', '#b5a882'), 'anda'], [nautilo, 'voa']], clima: 'vagalume', corClima: ['#f0dca0'] },
    '1.21.9': { ...campo, nome: 'The Copper Age', novidades: ['Golem de cobre', 'Baús de cobre', 'Ferramentas e armaduras de cobre', 'Prateleiras'], tom: '#c8683c',
      enfeites: [['bloco', '#c9714d', 1], ['bloco', '#5fa58c', 1], ['bloco', '#98897a', 1], ['lanterna', '#9fe08a', 2], ['casa', '#c9a26a', 1], ['bau', '', 1]],
      criaturas: [[escala(bipede('#c8704c', '#d98660', '#a85a3c', '#c8704c', '#3a1c10'), 1, .7).concat([[-.04, 1.13, -.04, .08, .2, .08, '#d98660']]), 'anda'], [escala(bipede('#5fa58c', '#70b89c', '#4a8a74', '#5fa58c', '#12382c'), 1, .7), 'anda']],
      clima: 'vagalume', corClima: ['#ffb37a'] },
    '1.21.6': { ...campo, nome: 'Chase the Skies', novidades: ['Ghast feliz, para voar', 'Arreios coloridos', 'Ghast ressecado'], tom: '#5aa0ea',
      enfeites: [['flor', '#f4f4f4', 3], ['flor', '#ffd23a', 2]], criaturas: [[ghast, 'voa'], [ghast, 'voa']], clima: 'vagalume', corClima: ['#ffffff'] },
    '1.21.5': { ...campo, nome: 'Spring to Life', novidades: ['Novos porcos, vacas e galinhas', 'Arbusto de vaga-lumes', 'Flores silvestres', 'Folhas no chão'], tom: '#4fae6a',
      enfeites: [['flor', '#ffe04a', 5], ['flor', '#f0a0d0', 4], ['arbusto', '#4f8f3a', 2]], criaturas: [[quadrupede('#f0a0a4', '#f5b0b2'), 'anda'], [quadrupede('#8a4a30', '#a05a3c'), 'anda']], clima: 'vagalume', corClima: ['#e8ff7a'] },
    '1.21.4': { nome: 'The Garden Awakens', novidades: ['Jardim pálido', 'Creaking', 'Carvalho-pálido', 'Resina'], tom: '#7f8894',
      topo: '#a9b0a6', terra: '#6f6a66', pedra: '#62656b', liquido: '#6f8496', arvore: 'bola', tronco: '#5c5552', folhas: ['#c6cbc4', '#b4bab2'], enfeites: [['flor', '#f0862a', 4], ['bloco', '#e8702a', 1]],
      criaturas: [[escala(bipede('#6a615e', '#7a706c', '#57504e', '#6a615e', '#ff8a2a'), 1, 1.15), 'anda']], clima: 'vagalume', corClima: ['#ff9a4a'] },
    '1.21': { nome: 'Tricky Trials', novidades: ['Câmaras de desafio', 'Breeze e Bogged', 'Maça', 'Fabricador automático'], tom: '#b0683c',
      topo: '#7f8b80', terra: '#5d6a60', pedra: '#4c564f', liquido: '#3a6fa0', enfeites: [['bloco', '#c9714d', 2], ['bloco', '#5fa58c', 2], ['lanterna', '#ffb04a', 3]],
      criaturas: [[breeze, 'voa'], [bipede('#6a7a4a', '#a3aa84', '#5a6a40'), 'anda']], clima: 'bolha', corClima: ['#cfe0ff'] },
    '1.20': { nome: 'Trails & Tales', novidades: ['Bosque de cerejeiras', 'Sniffer', 'Camelo', 'Arqueologia'], tom: '#d877a8',
      topo: '#8cc45e', terra: '#8a5e3b', pedra: '#85878c', liquido: '#58a8e0', arvore: 'bola', tronco: '#4a2c36', folhas: ['#f4a8cc', '#f8c0da', '#e890ba'], enfeites: [['flor', '#f6a6cc', 6]],
      criaturas: [[quadrupede('#a83a34', '#e0b050', '#8a5a34', .2).concat([[-.28, .61, -.4, .56, .1, .68, '#4f9a5a']]), 'anda'], [quadrupede('#dba04e', '#e5ae5e', '#c98e40', .5), 'anda']], clima: 'folha', corClima: ['#f8c0da', '#f4a8cc'] },
    '1.19': { nome: 'The Wild Update', novidades: ['Warden e a cidade ancestral', 'Mangue', 'Allay', 'Sapos'], tom: '#14707a',
      topo: '#1c4c56', terra: '#133640', pedra: '#353a44', liquido: '#2a7f88', arvore: 'bola', tronco: '#6a3434', folhas: ['#4f8a34'], enfeites: [['cristal', '#2ad0d8', 3], ['lanterna', '#4ff0f0', 2], ['arbusto', '#1f6a74', 2]],
      criaturas: [[bipede('#1d5a66', '#23707c', '#174550', '#1d5a66', '#7ffaf6').concat([[-.38, 1.45, -.04, .18, .3, .08, '#2aa8b0'], [.2, 1.45, -.04, .18, .3, .08, '#2aa8b0']]), 'anda'], [allay, 'voa']], clima: 'vagalume', corClima: ['#4ff0f0'] },
    '1.18': { nome: 'Caves & Cliffs, parte II', novidades: ['Montanhas muito mais altas', 'Cavernas gigantes', 'Mundo mais fundo'], tom: '#5f8fc4', relevo: 3.4,
      topo: '#f2f7fc', terra: '#8c9096', pedra: '#5f636b', liquido: '#3f7fd0', arvore: 'pinheiro', tronco: '#4f3620', folhas: ['#335f3c'], enfeites: [['cristal', '#5fe0e8', 1], ['cristal', '#e0705a', 1]], criaturas: [[cabra, 'pula']], clima: 'neve', corClima: ['#ffffff'] },
    '1.17': { nome: 'Caves & Cliffs, parte I', novidades: ['Axolotes', 'Cabras', 'Cobre e ametista', 'Luneta'], tom: '#8a5ad0',
      topo: '#6a9a3e', terra: '#7d8087', pedra: '#4b4d55', liquido: '#3fa0d0', lagoa: 2, arvore: 'bola', tronco: '#6a5240', folhas: ['#6f9f3c', '#d87ac0'], enfeites: [['cristal', '#b07af0', 5], ['bloco', '#c9714d', 1], ['bloco', '#7f5ab8', 1]],
      criaturas: [[quadrupede('#f5a8c4', '#fbbcd2', '#e890b0', .08), 'pula'], [cabra, 'pula']], clima: 'bolha', corClima: ['#d0a8ff'] },
    '1.16': { nome: 'Nether Update', novidades: ['Florestas carmesim e distorcida', 'Piglins e hoglins', 'Netherita', 'Strider'], tom: '#c03a1c',
      topo: '#a02a30', terra: '#6a2a2c', pedra: '#4c2022', liquido: '#ff7a1a', lagoa: 2.1, arvore: 'bola', tronco: '#7a2f4a', folhas: ['#b01c20', '#c62a28'],
      enfeites: [['cogumelo', '#1f9a90', 3], ['cogumelo', '#c02a2a', 2], ['bloco', '#3c343c', 1], ['lanterna', '#ffb04a', 1]],
      criaturas: [[bipede('#5a3a24', '#f0a890', '#4a3020').concat([[-.1, 1.24, .2, .2, .12, .06, '#e08a78']]), 'anda'], [strider, 'anda']], clima: 'bolha', corClima: ['#ff8a2a', '#ffc04a'] },
    '1.15': { ...campo, nome: 'Buzzy Bees', novidades: ['Abelhas', 'Colmeias', 'Blocos de mel'], tom: '#d09a2a',
      enfeites: [['flor', '#ffd23a', 4], ['flor', '#e0506a', 3], ['bloco', '#e8a83a', 2], ['bloco', '#f0b43a', 1]], criaturas: [[abelha, 'voa'], [abelha, 'voa'], [abelha, 'voa']], clima: 'vagalume', corClima: ['#ffd85a'] },
    '1.14': { ...campo, nome: 'Village & Pillage', novidades: ['Vilas renovadas', 'Saqueadores', 'Raposas e pandas', 'Bestas'], tom: '#5a9a5a', arvore: 'pinheiro', folhas: ['#3f7040'],
      enfeites: [['casa', '#c9a26a', 2], ['casa', '#d8d4c8', 1], ['lanterna', '#ffc86a', 2], ['flor', '#ffd23a', 2]], criaturas: [[quadrupede('#e08030', '#ea9040', '#4a3020'), 'pula'], [bipede('#6a4a34', '#d8a888', '#5a3e2c', '#6a4a34', '#2f6a3a'), 'anda']], clima: 'vagalume', corClima: ['#ffffff'] },
    '1.13': { nome: 'Update Aquatic', novidades: ['Oceanos com corais', 'Golfinhos e tartarugas', 'Tridente', 'Naufrágios'], tom: '#1f8ac0',
      topo: '#e6d8a4', terra: '#d2bd84', pedra: '#7f8fa0', liquido: '#2f9ae0', lagoa: 2.5, enfeites: [['cristal', '#f05a9a', 2], ['cristal', '#ffb83a', 2], ['cristal', '#a05af0', 2], ['arbusto', '#3f9a5a', 2]],
      criaturas: [[quadrupede('#4f9a4a', '#6ab05c', '#6ab05c', .08), 'anda'], [golfinho, 'voa']], clima: 'bolha', corClima: ['#bfe8ff'] },
    '1.12': { ...campo, nome: 'World of Color', novidades: ['Concreto colorido', 'Papagaios', 'Terracota vitrificada', 'Livro de receitas'], tom: '#9a4fc0',
      enfeites: ['#e03a3a', '#f0a02a', '#3aa0e0', '#8a3ac0', '#5ac040'].map((c) => ['bloco', c, 1]), criaturas: [[escala(bipede('#e03a3a', '#e84a4a', '#8a8a8a', '#3a6ae0'), .7, .5), 'pula']], clima: 'vagalume', corClima: ['#ff8ad0', '#8ad0ff', '#ffe08a'] },
    '1.9': { nome: 'Combat Update', novidades: ['Cidades do End', 'Élitros', 'Escudos', 'Novo sistema de combate'], tom: '#6a3a9a',
      topo: '#e4e6ac', terra: '#d5d79a', pedra: '#b9bb84', liquido: '#1c1428', enfeites: [['espigao', '#3a2c52', 3], ['bloco', '#a87aa8', 2], ['cristal', '#d8a0f0', 2]],
      criaturas: [[escala(bipede('#201a28', '#28212f', '#1a1620', '#201a28', '#e07af0'), .8, 1.35), 'anda']], clima: 'vagalume', corClima: ['#d070ff'] },
  };

  // 1.21.10 usa o tema da 1.21.9; 26.4.1 usa o da 26.4. Nunca passa para outra família de versões.
  function achar(id) {
    const n = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(id);
    if (!n) return null;
    for (let p = +(n[3] || 0); p > 0; p--) { const k = `${n[1]}.${n[2]}.${p}`; if (Object.hasOwn(TEMAS, k)) return TEMAS[k]; }
    const k = `${n[1]}.${n[2]}`;
    return Object.hasOwn(TEMAS, k) ? TEMAS[k] : null;
  }
  return { TEMAS, achar, enfeite: (tipo, cor) => ENFEITES[tipo](cor) };
})();
if (typeof module === 'object') module.exports = Temas;
