const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    title: 'ElectroCare',
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });

  if (process.env.ELECTRON_DEV) {
    win.loadURL('http://localhost:5173'); // режим разработки
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html')); // собранное приложение
  }
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
