const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const Store = require('electron-store');
const { ThingsBoardClient } = require('../services/thingsboard');

const store = new Store({ name: 'points-store' });
let mainWindow;
let loginWindow;
let tbClient;
let auth = {
  baseUrl: 'https://thingsboard.cloud',
  deviceId: 'cb5a75d0-d454-11f0-b238-bd8a9470eef2',
};

function createLoginWindow() {
  loginWindow = new BrowserWindow({
    width: 600,
    height: 700,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, '../renderer/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loginWindow.loadFile(path.join(__dirname, '../renderer/login.html'));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '../renderer/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
}

app.whenReady().then(() => {
  createLoginWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createLoginWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

function startPolling() {
  const poll = async () => {
    try {
      const attrs = await tbClient.getSharedAttributes(['id1', 'id2', 'id3']);
      // attrs: { id1: {id, point, point_higher}, ... }
      store.set('classes', attrs);
      mainWindow.webContents.send('data:update', attrs);
    } catch (err) {
      console.error('Polling error', err);
      mainWindow.webContents.send('data:error', {
        message: err.message || 'Lỗi tải dữ liệu từ ThingsBoard'
      });
    }
  };
  poll();
  setInterval(poll, 5000);
}
// Login handler
ipcMain.handle('auth:login', async (event, credentials) => {
  try {
    auth = { ...auth, username: credentials.username, password: credentials.password };
    tbClient = new ThingsBoardClient(auth);
    // simple check: try token
    await tbClient.ensureToken();
    
    // Close login window and create main window
    if (loginWindow) {
      loginWindow.close();
      loginWindow = null;
    }
    createWindow();
    startPolling();
    
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('auth:logout', async () => {
  try {
    tbClient = null;
    if (mainWindow) {
      mainWindow.close();
      mainWindow = null;
    }
    createLoginWindow();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Redeem voucher: deduct points but keep point_higher intact; update server
ipcMain.handle('voucher:redeem', async (event, { key, cost }) => {
  try {
    const classes = store.get('classes') || {};
    const current = classes[key];
    if (!current) throw new Error('Invalid class key');
    if ((current.point || 0) < cost) throw new Error('Not enough points');

    const updated = { ...current, point: (current.point || 0) - cost, point_higher: current.point_higher || 0 };
    classes[key] = updated;

    // Push to ThingsBoard as shared attributes update
    await tbClient.saveSharedAttributes({ [key]: updated });

    store.set('classes', classes);
    mainWindow.webContents.send('data:update', classes);

    return { ok: true, data: updated };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// Manual refresh from renderer
ipcMain.handle('data:refresh', async () => {
  try {
    const attrs = await tbClient.getSharedAttributes(['id1', 'id2', 'id3']);
    store.set('classes', attrs);
    mainWindow.webContents.send('data:update', attrs);
    return { ok: true };
  } catch (err) {
    mainWindow.webContents.send('data:error', { message: err.message });
    return { ok: false, error: err.message };
  }
});
