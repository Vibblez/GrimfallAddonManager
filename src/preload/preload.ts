// filepath: src/preload/preload.ts
import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('api', {
  // Path detection
  detectGrimfallPath: () => ipcRenderer.invoke('detect-grimfall-path'),
  setGrimfallPath: (path: string) => ipcRenderer.invoke('set-grimfall-path', path),
  getGrimfallPath: () => ipcRenderer.invoke('get-grimfall-path'),

  // Addon management
  scanAddons: () => ipcRenderer.invoke('scan-addons'),
  getAddonDetails: (addonPath: string) => ipcRenderer.invoke('get-addon-details', addonPath),

  // GitHub integration
  addGitHubRepo: (repoUrl: string) => ipcRenderer.invoke('add-github-repo', repoUrl),
  getMonitoredRepos: () => ipcRenderer.invoke('get-monitored-repos'),
  removeGitHubRepo: (repoUrl: string) => ipcRenderer.invoke('remove-github-repo', repoUrl),
  checkForUpdates: (repoUrl: string) => ipcRenderer.invoke('check-for-updates', repoUrl),
  downloadAndInstall: (repoUrl: string, version: string) => 
    ipcRenderer.invoke('download-and-install', repoUrl, version),

  // Self-update
  setUpdateRepo: (repoUrl: string) => ipcRenderer.invoke('set-update-repo', repoUrl),
  getUpdateRepo: () => ipcRenderer.invoke('get-update-repo'),
  checkForManagerUpdate: () => ipcRenderer.invoke('check-for-manager-update'),
  downloadManagerUpdate: (version: string) => 
    ipcRenderer.invoke('download-manager-update', version),

  // Dialog helpers
  showOpenDialog: (options: object) => ipcRenderer.invoke('show-open-dialog', options),
});

// Type definitions for the exposed API
declare global {
  interface Window {
    api: {
      detectGrimfallPath: () => Promise<string | null>;
      setGrimfallPath: (path: string) => Promise<boolean>;
      getGrimfallPath: () => Promise<string | null>;
      scanAddons: () => Promise<AddonInfo[]>;
      getAddonDetails: (addonPath: string) => Promise<AddonInfo | null>;
      addGitHubRepo: (repoUrl: string) => Promise<boolean>;
      getMonitoredRepos: () => Promise<string[]>;
      removeGitHubRepo: (repoUrl: string) => Promise<boolean>;
      checkForUpdates: (repoUrl: string) => Promise<ReleaseInfo | null>;
      downloadAndInstall: (repoUrl: string, version: string) => Promise<boolean>;
      setUpdateRepo: (repoUrl: string) => Promise<boolean>;
      getUpdateRepo: () => Promise<string | null>;
      checkForManagerUpdate: () => Promise<UpdateInfo | null>;
      downloadManagerUpdate: (version: string) => Promise<boolean>;
      showOpenDialog: (options: object) => Promise<{ canceled: boolean; filePaths: string[] }>;
    };
  }
}

interface AddonInfo {
  name: string;
  folderName: string;
  path: string;
  version: string;
  title: string;
  author: string;
  description: string;
  interfaceVersion: string;
  enabled: boolean;
}

interface ReleaseInfo {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at: string;
  assets: Array<{
    name: string;
    browser_download_url: string;
    size: number;
  }>;
}

interface UpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseInfo: ReleaseInfo | null;
}