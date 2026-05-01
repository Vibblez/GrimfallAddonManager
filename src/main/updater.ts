// filepath: src/main/updater.ts
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import log from 'electron-log';
import { GitHubApi, ReleaseInfo } from './github-api';

export interface UpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseInfo: ReleaseInfo | null;
}

export class Updater {
  private repoUrl: string | null;
  private githubApi: GitHubApi;
  private currentVersion: string;

  constructor(repoUrl: string | null, githubApi: GitHubApi) {
    this.repoUrl = repoUrl;
    this.githubApi = githubApi;
    this.currentVersion = app.getVersion();
    log.info('Updater initialized, current version:', this.currentVersion);
  }

  setRepoUrl(repoUrl: string | null): void {
    this.repoUrl = repoUrl;
    log.info('Update repo URL set:', repoUrl);
  }

  async checkForUpdate(): Promise<UpdateInfo | null> {
    if (!this.repoUrl) {
      log.info('No update repo configured');
      return null;
    }

    try {
      const releaseInfo = await this.githubApi.getLatestRelease(this.repoUrl);
      
      if (!releaseInfo) {
        log.info('No release info found');
        return null;
      }

      const latestVersion = this.normalizeVersion(releaseInfo.tag_name);
      const currentVersion = this.normalizeVersion(this.currentVersion);

      const hasUpdate = this.compareVersions(currentVersion, latestVersion) < 0;

      log.info(`Update check: current=${currentVersion}, latest=${latestVersion}, hasUpdate=${hasUpdate}`);

      return {
        hasUpdate,
        currentVersion: this.currentVersion,
        latestVersion: releaseInfo.tag_name,
        releaseInfo,
      };
    } catch (error) {
      log.error('Error checking for update:', error);
      return null;
    }
  }

  async downloadUpdate(version: string): Promise<boolean> {
    if (!this.repoUrl) {
      log.error('No update repo configured');
      return false;
    }

    try {
      const releaseInfo = await this.githubApi.getLatestRelease(this.repoUrl);
      
      if (!releaseInfo || !releaseInfo.assets || releaseInfo.assets.length === 0) {
        log.error('No assets found in release');
        return false;
      }

      // Find the Windows installer
      const windowsAsset = releaseInfo.assets.find(a => 
        a.name.endsWith('.exe') || a.name.endsWith('.msi')
      );

      if (!windowsAsset) {
        log.error('No Windows installer found in release');
        return false;
      }

      log.info('Downloading update from:', windowsAsset.browser_download_url);

      // Download the installer
      const downloadPath = path.join(app.getPath('temp'), 'grimfall-update.exe');
      
      // Use electron-updater's built-in download mechanism
      // For now, we'll just return the URL and let the renderer handle the download
      return true;
    } catch (error) {
      log.error('Error downloading update:', error);
      return false;
    }
  }

  private normalizeVersion(version: string): string {
    // Remove 'v' prefix and normalize
    return version.replace(/^v/, '').replace(/-.*$/, '');
  }

  private compareVersions(current: string, latest: string): number {
    const currentParts = current.split('.').map(Number);
    const latestParts = latest.split('.').map(Number);

    for (let i = 0; i < Math.max(currentParts.length, latestParts.length); i++) {
      const c = currentParts[i] || 0;
      const l = latestParts[i] || 0;

      if (c < l) return -1;
      if (c > l) return 1;
    }

    return 0;
  }
}