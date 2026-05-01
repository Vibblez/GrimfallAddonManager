// filepath: src/main/addon-manager.ts
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';
import { app } from 'electron';
import log from 'electron-log';
import { GitHubApi } from './github-api';

export interface AddonInfo {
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

export class AddonManager {
  private addonPath: string | null;
  private githubApi: GitHubApi;

  constructor(addonPath: string | null) {
    this.addonPath = addonPath;
    this.githubApi = new GitHubApi();
    log.info('AddonManager initialized with path:', addonPath);
  }

  setAddonPath(newPath: string): void {
    this.addonPath = newPath;
    log.info('Addon path updated:', newPath);
  }

  getAddonPath(): string | null {
    return this.addonPath;
  }

  async scanAddons(): Promise<AddonInfo[]> {
    if (!this.addonPath) {
      log.warn('No addon path configured');
      return [];
    }

    const addonsFolder = path.join(this.addonPath, 'Interface', 'AddOns');
    
    if (!fs.existsSync(addonsFolder)) {
      log.warn('Addons folder does not exist:', addonsFolder);
      return [];
    }

    const addons: AddonInfo[] = [];

    try {
      const entries = fs.readdirSync(addonsFolder, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.isDirectory()) {
          const addonPath = path.join(addonsFolder, entry.name);
          const tocFile = await this.findTocFile(addonPath);

          if (tocFile) {
            const addonInfo = await this.parseTocFile(addonPath, entry.name);
            addons.push(addonInfo);
          }
        }
      }

      log.info(`Found ${addons.length} addons`);
    } catch (error) {
      log.error('Error scanning addons:', error);
    }

    return addons;
  }

  private async findTocFile(addonFolder: string): Promise<string | null> {
    try {
      const files = fs.readdirSync(addonFolder);
      
      // Look for .toc files
      const tocFiles = files.filter(f => f.endsWith('.toc'));
      
      if (tocFiles.length > 0) {
        // Return the first .toc file (usually the main one)
        return path.join(addonFolder, tocFiles[0]);
      }
    } catch (error) {
      log.error('Error finding TOC file:', error);
    }

    return null;
  }

  private async parseTocFile(addonPath: string, folderName: string): Promise<AddonInfo> {
    const tocFile = await this.findTocFile(addonPath);
    
    let version = 'Unknown';
    let title = folderName;
    let author = 'Unknown';
    let description = '';
    let interfaceVersion = '';

    if (tocFile && fs.existsSync(tocFile)) {
      try {
        const content = fs.readFileSync(tocFile, 'utf-8');
        const lines = content.split('\n');

        for (const line of lines) {
          const trimmed = line.trim();
          
          if (trimmed.startsWith('## Version:')) {
            version = trimmed.substring('## Version:'.length).trim();
          } else if (trimmed.startsWith('## Title:')) {
            title = trimmed.substring('## Title:'.length).trim();
          } else if (trimmed.startsWith('## Author:')) {
            author = trimmed.substring('## Author:'.length).trim();
          } else if (trimmed.startsWith('## Notes:')) {
            description = trimmed.substring('## Notes:'.length).trim();
          } else if (trimmed.startsWith('## Interface:')) {
            interfaceVersion = trimmed.substring('## Interface:'.length).trim();
          }
        }
      } catch (error) {
        log.error('Error parsing TOC file:', error);
      }
    }

    return {
      name: folderName,
      folderName: folderName,
      path: addonPath,
      version,
      title,
      author,
      description,
      interfaceVersion,
      enabled: true, // Addons are enabled by default unless there's a .bak or disabled file
    };
  }

  async getAddonDetails(addonPath: string): Promise<AddonInfo | null> {
    try {
      const folderName = path.basename(addonPath);
      return await this.parseTocFile(addonPath, folderName);
    } catch (error) {
      log.error('Error getting addon details:', error);
      return null;
    }
  }

  async downloadAndInstall(repoUrl: string, version: string): Promise<void> {
    if (!this.addonPath) {
      throw new Error('No addon path configured');
    }

    const addonsFolder = path.join(this.addonPath, 'Interface', 'AddOns');

    // Ensure the AddOns folder exists
    if (!fs.existsSync(addonsFolder)) {
      fs.mkdirSync(addonsFolder, { recursive: true });
    }

    // Get the download URL
    const downloadUrl = await this.githubApi.downloadReleaseZip(repoUrl, addonsFolder);
    
    if (!downloadUrl) {
      throw new Error('Failed to get download URL');
    }

    // Download the file
    const tempPath = path.join(app.getPath('temp'), 'addon-download.zip');
    await this.downloadFile(downloadUrl, tempPath);

    // Extract the zip
    await this.extractZip(tempPath, addonsFolder);

    // Clean up
    if (fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
    }

    log.info('Addon downloaded and installed successfully');
  }

  private downloadFile(url: string, destination: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const protocol = url.startsWith('https') ? https : http;

      const request = protocol.get(url, (response) => {
        // Handle redirects
        if (response.statusCode === 301 || response.statusCode === 302) {
          const redirectUrl = response.headers.location;
          if (redirectUrl) {
            this.downloadFile(redirectUrl, destination).then(resolve).catch(reject);
            return;
          }
        }

        if (response.statusCode !== 200) {
          reject(new Error(`Download failed with status: ${response.statusCode}`));
          return;
        }

        const fileStream = fs.createWriteStream(destination);
        
        response.pipe(fileStream);
        
        fileStream.on('finish', () => {
          fileStream.close();
          resolve();
        });

        fileStream.on('error', (err) => {
          fs.unlink(destination, () => {});
          reject(err);
        });
      });

      request.on('error', reject);
    });
  }

  private async extractZip(zipPath: string, destination: string): Promise<void> {
    // Simple ZIP extraction without external dependencies
    // In production, you'd use a proper zip library like adm-zip
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(zipPath);
    zip.extractAllTo(destination, true);
    
    log.info('ZIP extracted to:', destination);
  }

  async deleteAddon(addonName: string): Promise<boolean> {
    if (!this.addonPath) {
      return false;
    }

    const addonFolder = path.join(this.addonPath, 'Interface', 'AddOns', addonName);

    try {
      if (fs.existsSync(addonFolder)) {
        fs.rmSync(addonFolder, { recursive: true, force: true });
        log.info('Deleted addon:', addonName);
        return true;
      }
    } catch (error) {
      log.error('Error deleting addon:', error);
    }

    return false;
  }
}