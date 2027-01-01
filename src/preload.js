'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const ask = (name) => (arg) => ipcRenderer.invoke(name, arg);
contextBridge.exposeInMainWorld('mare', {
  state: ask('state'), versions: ask('versions'), notes: ask('notes'), play: ask('play'), loaders: ask('loaders'), pvp: ask('pvp'), openVersion: ask('openVersion'), supportForge: ask('supportForge'), servers: ask('servers'), addServer: ask('addServer'), removeServer: ask('removeServer'), cancel: ask('cancel'),
  save: ask('save'), free: ask('free'), login: ask('login'), loginCode: ask('loginCode'), cancelLogin: ask('cancelLogin'),
  logout: ask('logout'), openMicrosoft: ask('openMicrosoft'), openFolder: ask('openFolder'), openLog: ask('openLog'),
  minimize: ask('minimize'), close: ask('close'),
  on: (fn) => ipcRenderer.on('event', (_, e) => fn(e)),
});
