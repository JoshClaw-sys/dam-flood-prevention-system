const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');

const serverUrl = (process.env.DAM_SERVER_URL || 'http://localhost:3580').replace(/\/$/, '');

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 360,
    minHeight: 600,
    backgroundColor: '#eef3f7',
    title: 'Dam Flood Prevention System',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  window.loadURL(serverUrl).catch(() => {
    void window.loadFile(path.join(__dirname, 'offline.html'));
  });

  window.webContents.on('did-fail-load', (_event, _errorCode, _errorDescription, _validatedURL, isMainFrame) => {
    if (isMainFrame && !window.webContents.getURL().startsWith('file://')) {
      void window.loadFile(path.join(__dirname, 'offline.html'));
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
