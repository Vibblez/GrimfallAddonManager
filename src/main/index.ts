// filepath: src/main/index.ts
import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import * as path from 'path';
import log from 'electron-log';
import { PathDetector } from './path-detector';
import { GitHubApi } from './github-api';
import { Updater } from './updater';
import { AddonManager } from './addon-manager';
import { ConfigStore } from './config-store';

// Configure logging
log.transports.file.level = 'info';
log.transports.console.level = 'debug';
log.info('Application starting...');

// Global exception handlers
process.on('uncaughtException', (error) => {
  log.error('Uncaught Exception:', error);
  dialog.showErrorBox('Error', `An unexpected error occurred: ${error.message}`);
  app.exit(1);
});

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled Rejection:', reason);
});

let mainWindow: BrowserWindow | null = null;
let configStore: ConfigStore;
let pathDetector: PathDetector;
let githubApi: GitHubApi;
let addonManager: AddonManager;
let updater: Updater;

async function createWindow(): Promise<void> {
  log.info('Creating main window...');

  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 800,
    minHeight: 600,
    title: 'Grimfall Addon Manager',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  mainWindow.loadFile(path.join(__dirname, '../../src/renderer/index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    log.info('Main window displayed');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function initializeApp(): Promise<void> {
  log.info('Initializing application components...');

  // Initialize config store
  configStore = new ConfigStore();
  await configStore.load();

  // Initialize path detector
  pathDetector = new PathDetector();

  // Initialize GitHub API
  githubApi = new GitHubApi();

  // Initialize addon manager
  const grimfallPath = configStore.get('grimfallPath') as string | null;
  addonManager = new AddonManager(grimfallPath);

  // Initialize updater
  const updateRepo = configStore.get('updateRepo') as string | null;
  updater = new Updater(updateRepo, githubApi);

  log.info('Application components initialized');
}

function setupIpcHandlers(): void {
  log.info('Setting up IPC handlers...');

  // Path detection
  ipcMain.handle('detect-grimfall-path', async () => {
    log.info('Detecting Grimfall path...');
    const detectedPath = await pathDetector.detect();
    return detectedPath;
  });

  ipcMain.handle('set-grimfall-path', async (_, newPath: string) => {
    log.info('Setting Grimfall path:', newPath);
    configStore.set('grimfallPath', newPath);
    addonManager.setAddonPath(newPath);
    return true;
  });

  ipcMain.handle('get-grimfall-path', async () => {
    return configStore.get('grimfallPath');
  });

  // Addon management
  ipcMain.handle('scan-addons', async () => {
    log.info('Scanning for addons...');
    const addons = await addonManager.scanAddons();
    return addons;
  });

  ipcMain.handle('get-addon-details', async (_, addonPath: string) => {
    return addonManager.getAddonDetails(addonPath);
  });

  // GitHub integration
  ipcMain.handle('add-github-repo', async (_, repoUrl: string) => {
    log.info('Adding GitHub repo:', repoUrl);
    const repos = configStore.get('monitoredRepos') as string[] || [];
    if (!repos.includes(repoUrl)) {
      repos.push(repoUrl);
      configStore.set('monitoredRepos', repos);
    }
    return true;
  });

  ipcMain.handle('get-monitored-repos', async () => {
    return configStore.get('monitoredRepos') || [];
  });

  ipcMain.handle('remove-github-repo', async (_, repoUrl: string) => {
    const repos = configStore.get('monitoredRepos') as string[] || [];
    const index = repos.indexOf(repoUrl);
    if (index > -1) {
      repos.splice(index, 1);
      configStore.set('monitoredRepos', repos);
    }
    return true;
  });

  ipcMain.handle('check-for-updates', async (_, repoUrl: string) => {
    log.info('Checking for updates:', repoUrl);
    try {
      const latestRelease = await githubApi.getLatestRelease(repoUrl);
      return latestRelease;
    } catch (error) {
      log.error('Error checking for updates:', error);
      return null;
    }
  });

  ipcMain.handle('download-and-install', async (_, repoUrl: string, version: string) => {
    log.info('Downloading and installing:', repoUrl, version);
    try {
      await addonManager.downloadAndInstall(repoUrl, version);
      return true;
    } catch (error) {
      log.error('Error downloading addon:', error);
      return false;
    }
  });

  // Self-update
  ipcMain.handle('set-update-repo', async (_, repoUrl: string) => {
    log.info('Setting update repo:', repoUrl);
    configStore.set('updateRepo', repoUrl);
    updater.setRepoUrl(repoUrl);
    return true;
  });

  ipcMain.handle('get-update-repo', async () => {
    return configStore.get('updateRepo');
  });

  ipcMain.handle('check-for-manager-update', async () => {
    log.info('Checking for manager updates...');
    try {
      const updateInfo = await updater.checkForUpdate();
      return updateInfo;
    } catch (error) {
      log.error('Error checking for manager update:', error);
      return null;
    }
  });

  ipcMain.handle('download-manager-update', async (_, version: string) => {
    log.info('Downloading manager update:', version);
    try {
      await updater.downloadUpdate(version);
      return true;
    } catch (error) {
      log.error('Error downloading manager update:', error);
      return false;
    }
  });

  // Dialog helpers
  ipcMain.handle('show-open-dialog', async (_, options: Electron.OpenDialogOptions) => {
    const result = await dialog.showOpenDialog(mainWindow!, options);
    return result;
  });

  log.info('IPC handlers set up');
}

app.whenReady().then(async () => {
  log.info('App ready event fired');

  try {
    await initializeApp();
    await createWindow();
    setupIpcHandlers();
  } catch (error) {
    log.error('Failed to initialize app:', error);
    dialog.showErrorBox('Initialization Error', `Failed to start application: ${error}`);
    app.exit(1);
  }
});

app.on('window-all-closed', () => {
  log.info('All windows closed');
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('quit', () => {
  log.info('Application quitting');
});