'use strict';
const { app, BrowserWindow, ipcMain, shell, safeStorage, nativeTheme } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Engine, parseAddress, scrubLog } = require('./engine');
const { Mods, NAMES } = require('./mods');
const auth = require('./auth');

// Menos memória: a interface é pequena e não precisa destes recursos.
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=128');
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,BackForwardCache');
app.commandLine.appendSwitch('renderer-process-limit', '1');

const base = process.platform === 'win32' ? app.getPath('appData')
  : process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support')
  : process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local/share');
// A pasta mantém o nome antigo para não baixar o jogo de novo.
const DATA = process.env.MARE_DATA || path.join(base, 'mare-launcher');
app.setPath('userData', path.join(DATA, 'janela'));
// No Linux com Wayland, o ícone da barra de tarefas vem do atalho com este nome: o do .deb ou o que o iniciar.sh cria.
// No Windows, junta a janela ao atalho fixado na barra de tarefas.
if (process.platform === 'win32') app.setAppUserModelId('io.github.dogeppvp.jecagem');
if (process.platform === 'linux') app.setDesktopName(app.isPackaged ? 'jecagem.desktop' : 'jecagem-pasta.desktop');

// A pasta Jecagem fica à vista, na pasta pessoal.
const HOME = process.env.MARE_DATA ? path.join(DATA, 'Jecagem') : path.join(os.homedir(), 'Jecagem');
const engine = new Engine(DATA, HOME);
const mods = new Mods(engine);
const file = (n) => path.join(DATA, n);
const totalMB = Math.floor(os.totalmem() / 1048576);
const maxMemory = Math.max(2048, Math.floor((totalMB - 2048) / 512) * 512);
const defaults = { theme: 'noite', memory: Math.min(4096, maxMemory), closeOnPlay: true, last: '', lastMod: '' };

const readJSON = (n) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return null; } };
// Grava ao lado e troca, para uma queda de energia não deixar o arquivo pela metade.
function writeFile(n, data, opts) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(file(n + '.part'), data, opts);
  fs.renameSync(file(n + '.part'), file(n));
}
const isMod = (m) => Object.hasOwn(NAMES, m);
// ID do aplicativo na Microsoft: cadastrado uma vez por quem mantém o launcher, igual para todos.
const CLIENT_ID = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../config.json'), 'utf8')).microsoftClientId.trim(); } catch { return ''; } })();
let settings = { ...defaults, ...readJSON('ajustes.json') };
// Mundos criados antes de existir uma pasta por versão vão para a da última versão usada.
try {
  const old = path.join(DATA, 'jogo');
  if (settings.last && fs.existsSync(old)) {
    const dest = engine.versionDir(settings.last);
    if (!fs.existsSync(dest)) { fs.mkdirSync(HOME, { recursive: true }); fs.renameSync(old, dest); }
  }
} catch (e) { console.error('Não foi possível mover os mundos antigos:', e.message); }
let servers = readJSON('servidores.json') || [];
let session = null, win = null, job = null, loginJob = null, playing = false;
// Enquanto o jogo roda, a janela é fechada para liberar memória e volta quando ele termina.
let waiting = false, lastExit = null;

function saveSettings(patch) {
  const ok = {};
  if (['noite', 'nevoa'].includes(patch.theme)) ok.theme = patch.theme;
  if (Number.isInteger(patch.memory)) ok.memory = Math.min(maxMemory, Math.max(1024, patch.memory));
  if (typeof patch.closeOnPlay === 'boolean') ok.closeOnPlay = patch.closeOnPlay;
  if (typeof patch.last === 'string') ok.last = patch.last;
  if (typeof patch.lastMod === 'string') ok.lastMod = isMod(patch.lastMod) ? patch.lastMod : '';
  settings = { ...settings, ...ok };
  writeFile('ajustes.json', JSON.stringify(settings, null, 2));
}

// A conta só vai para o disco cifrada pelo chaveiro do sistema.
const canStore = () => safeStorage.isEncryptionAvailable()
  && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
function saveSession(s) {
  session = s;
  if (!s) fs.rmSync(file('conta.bin'), { force: true });
  else if (canStore()) writeFile('conta.bin', safeStorage.encryptString(JSON.stringify(s)), { mode: 0o600 });
}
function loadSession() {
  if (!fs.existsSync(file('conta.bin'))) return;
  try { session = JSON.parse(safeStorage.decryptString(fs.readFileSync(file('conta.bin')))); } catch { session = null; }
}

function saveServers(list) {
  servers = list;
  writeFile('servidores.json', JSON.stringify(servers, null, 2));
  return servers;
}

function freeMB() {
  try { return Math.floor(+/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1] / 1024); }
  catch { return Math.floor(os.freemem() / 1048576); }
}
const send = (e) => { if (win && !win.isDestroyed()) win.webContents.send('event', e); };
const publicState = () => ({ settings, canLogin: !!CLIENT_ID, account: session && { name: session.name, stored: canStore() }, totalMB, maxMemory, freeMB: freeMB() });

const handlers = {
  state: () => { const closed = lastExit; lastExit = null; return { ...publicState(), closed }; },
  free: freeMB,
  versions: () => engine.versions((v) => send({ type: 'versions', data: v })),
  notes: () => engine.notes(),
  save: (p) => { saveSettings(p || {}); return publicState(); },
  pvp: () => mods.pvpPacks(),
  loaders: (mc) => mods.options(String(mc)),
  async openVersion({ id, mod }) {
    if (!engine.manifest?.versions.some((v) => v.id === id)) throw new Error('Versão desconhecida.');
    return shell.openPath(await engine.prepareDir(engine.versionDir(id, isMod(mod) && NAMES[mod]), isMod(mod)));
  },
  supportForge: () => shell.openExternal('https://www.patreon.com/LexManos/'),
  servers: () => servers,
  addServer({ name, address, version, mod }) {
    const { text } = parseAddress(address);
    return saveServers([...servers, { id: crypto.randomUUID(), name: String(name).trim().slice(0, 40) || text, address: text, version: String(version), mod: isMod(mod) ? mod : '' }]);
  },
  removeServer: (id) => saveServers(servers.filter((s) => s.id !== id)),
  cancel: () => job?.abort(new Error('cancelado')),
  minimize: () => win.minimize(),
  close: () => win.close(),
  openFolder: () => { fs.mkdirSync(HOME, { recursive: true }); return shell.openPath(HOME); },
  openLog: async () => { await scrubLog(file('ultimo-jogo.log')); return shell.openPath(file('ultimo-jogo.log')); },
  openMicrosoft: () => shell.openExternal('https://www.microsoft.com/link'),
  logout: () => { saveSession(null); return publicState(); },
  cancelLogin: () => loginJob?.abort(new Error('cancelado')),

  login: () => login(async (signal) => {
    const ms = await auth.browserLogin(CLIENT_ID, (url) => shell.openExternal(url), signal);
    if (win && !win.isDestroyed()) { win.restore(); win.focus(); }
    return ms;
  }),
  loginCode: () => login(async (signal) => {
    const dc = await auth.startDeviceCode(CLIENT_ID);
    signal.throwIfAborted();
    send({ type: 'code', code: dc.user_code });
    return auth.waitForCode(CLIENT_ID, dc, signal);
  }),

  async play({ id, mod, server: serverId }) {
    if (job || playing) return { busy: true };
    const server = serverId && servers.find((s) => s.id === serverId)?.address;
    if (serverId && !server) throw new Error('Este servidor não está mais na lista.');
    if (server && !session) throw new Error('A demo não entra em servidores. Entre com sua conta Microsoft.');
    job = new AbortController();
    try {
      saveSettings({ last: id, lastMod: mod || '' });
      const report = (p) => send({ type: 'progress', ...p });
      const meta = mod ? await mods.install(id, mod, report, job.signal) : await engine.install(id, report, job.signal);
      const before = session;
      const fresh = before && await auth.refresh(before);
      job.signal.throwIfAborted();
      // Sair ou trocar de conta durante a espera vale mais do que a renovação.
      if (session !== before) throw new Error('Sua conta mudou. Clique em Jogar de novo.');
      if (fresh !== before) saveSession(fresh);
      send({ type: 'progress', phase: 'abrir' });
      await watch(await engine.launch(meta, session, { memory: settings.memory, server }));
      return { started: true, playing };
    } catch (e) {
      if (job.signal.aborted) return { cancelled: true };
      throw e;
    } finally { job = null; }
  },
};

async function login(getToken) {
  if (!CLIENT_ID) throw new Error('O login ainda não foi ativado neste launcher.');
  loginJob?.abort(new Error('cancelado'));
  const { signal } = loginJob = new AbortController();
  const s = await auth.minecraftSession(CLIENT_ID, await getToken(signal));
  signal.throwIfAborted();
  saveSession(s);
  return publicState();
}

// Espera alguns segundos para garantir que o jogo abriu, e só então fecha a janela do launcher.
function watch({ child, logFile, logs }) {
  return new Promise((resolve, reject) => {
    playing = true;
    let timer = setTimeout(() => {
      timer = null;
      resolve();
      if (settings.closeOnPlay) setTimeout(() => { if (playing && win) win.destroy(); }, 700);
    }, 9000);
    child.once('error', (e) => { clearTimeout(timer); playing = false; reject(new Error('O Java não abriu: ' + e.message)); });
    child.once('exit', async (exitCode, signal) => {
      const code = exitCode ?? signal;
      playing = false;
      for (const f of logs) await scrubLog(f).catch(() => {});
      const back = waiting;
      waiting = false;
      if (back) { lastExit = { code }; createWindow(); }
      if (timer) {
        clearTimeout(timer);
        if (code === 0) return resolve();
        console.error(fs.readFileSync(logFile, 'utf8').slice(-3000));
        reject(new Error('O jogo fechou ao abrir. Veja o registro para saber o motivo.'));
      } else if (!back) send({ type: 'closed', code });
    });
  });
}

for (const [name, fn] of Object.entries(handlers)) {
  ipcMain.handle(name, async (ev, arg) => {
    if (ev.sender !== win?.webContents) return { error: 'Origem inválida' };
    try { return { value: await fn(arg) }; }
    catch (e) {
      const offline = e.message === 'fetch failed' || e.name === 'TimeoutError';
      return { error: offline ? 'Sem conexão com os servidores. Confira a internet e tente de novo.' : e.message };
    }
  });
}

function createWindow() {
  const dark = settings.theme === 'noite';
  nativeTheme.themeSource = dark ? 'dark' : 'light';
  win = new BrowserWindow({
    width: 880, height: 540, minWidth: 740, minHeight: 460, frame: false, show: false,
    backgroundColor: dark ? '#040408' : '#cfd5df', title: 'Jecagem', icon: path.join(__dirname, '../ui/icones/jecagem-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, spellcheck: false },
  });
  win.removeMenu();
  win.once('ready-to-show', () => win.show());
  win.once('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, '../ui/index.html'), { query: { tema: settings.theme } });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win) { win.restore(); win.focus(); }
    else if (waiting) { waiting = false; createWindow(); }
  });
  app.whenReady().then(() => { loadSession(); createWindow(); mods.options('').catch(() => {}); });
  app.on('window-all-closed', () => { if (playing && settings.closeOnPlay) { waiting = true; return; } job?.abort(new Error('cancelado')); app.quit(); });
}
