const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  onDataUpdate: (cb) => ipcRenderer.on('data:update', (e, data) => cb(data)),
  onError: (cb) => ipcRenderer.on('data:error', (e, err) => cb(err)),
  redeemVoucher: (key, cost) => ipcRenderer.invoke('voucher:redeem', { key, cost }),
  refresh: () => ipcRenderer.invoke('data:refresh'),
  login: (username, password) => ipcRenderer.invoke('auth:login', { username, password }),
  logout: () => ipcRenderer.invoke('auth:logout')
});
