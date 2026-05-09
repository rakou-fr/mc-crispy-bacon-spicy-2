const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  // Window controls
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close:    () => ipcRenderer.send('window:close'),

  // Auth
  verifyAuth: (id, password) => ipcRenderer.invoke('auth:verify', { id, password }),

  // Config
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),

  // Stats
  getStats: () => ipcRenderer.invoke('stats:today'),

  // Logs
  getLogs: (limit) => ipcRenderer.invoke('logs:get', limit),
  clearLogs: () => ipcRenderer.invoke('logs:clear'),

  // History
  getHistory: () => ipcRenderer.invoke('history:get'),

  // Reports
  getReports: () => ipcRenderer.invoke('reports:get'),
  generateReport: () => ipcRenderer.invoke('reports:generate'),

  // Bot
  startBot: () => ipcRenderer.invoke('bot:start'),
  stopBot:  () => ipcRenderer.invoke('bot:stop'),
  getBotStatus: () => ipcRenderer.invoke('bot:status'),

  // Events
  on: (channel, cb) => {
    const allowed = ['log:new', 'stats:updated', 'bot:status', 'bot:next'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (_, data) => cb(data));
  },
  off: (channel, cb) => ipcRenderer.removeListener(channel, cb),
});