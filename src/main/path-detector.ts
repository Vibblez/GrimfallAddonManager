// filepath: src/main/path-detector.ts
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import log from 'electron-log';

const execAsync = promisify(exec);

// Common registry paths to check for WoW installations
const REGISTRY_PATHS = [
  'HKLM\\SOFTWARE\\Wow6432Node\\Blizzard Entertainment\\World of Warcraft',
  'HKLM\\SOFTWARE\\Blizzard Entertainment\\World of Warcraft',
  'HKCU\\SOFTWARE\\Wow6432Node\\Blizzard Entertainment\\World of Warcraft',
  'HKCU\\SOFTWARE\\Blizzard Entertainment\\World of Warcraft',
];

// Common Grimfall folder names
const GRIMFALL_FOLDER_NAMES = [
  'Grimfall',
  'Grimfall_Launcher',
  'GrimfallLauncher',
  'Grimfall-Server',
  'GrimfallPrivate',
];

// Common game installation paths
const COMMON_PATHS = [
  'C:\\Program Files\\Grimfall',
  'C:\\Program Files (x86)\\Grimfall',
  'C:\\Games\\Grimfall',
  'C:\\Program Files\\World of Warcraft\\_retail_',
  'C:\\Program Files\\World of Warcraft\\_classic_',
  'C:\\Users\\Public\\Games\\World of Warcraft',
];

export class PathDetector {
  async detect(): Promise<string | null> {
    log.info('Starting Grimfall path detection...');

    // First, check if there's a saved path in common locations
    const savedPath = await this.checkSavedPaths();
    if (savedPath) {
      log.info('Found saved Grimfall path:', savedPath);
      return savedPath;
    }

    // Try registry detection
    const registryPath = await this.detectFromRegistry();
    if (registryPath && await this.isValidPath(registryPath)) {
      log.info('Found Grimfall path from registry:', registryPath);
      return registryPath;
    }

    // Try common paths
    for (const commonPath of COMMON_PATHS) {
      if (await this.isValidPath(commonPath)) {
        log.info('Found valid path at common location:', commonPath);
        return commonPath;
      }
    }

    // Try to find Grimfall folder in various locations
    const foundPath = await this.scanForGrimfallFolder();
    if (foundPath) {
      log.info('Found Grimfall folder:', foundPath);
      return foundPath;
    }

    log.info('Could not auto-detect Grimfall installation');
    return null;
  }

  private async checkSavedPaths(): Promise<string | null> {
    // Check common app data locations for saved paths
    const possiblePaths = [
      path.join(process.env.APPDATA || '', 'Grimfall', 'path.txt'),
      path.join(process.env.LOCALAPPDATA || '', 'Grimfall', 'path.txt'),
    ];

    for (const p of possiblePaths) {
      try {
        if (fs.existsSync(p)) {
          const savedPath = fs.readFileSync(p, 'utf-8').trim();
          if (savedPath && await this.isValidPath(savedPath)) {
            return savedPath;
          }
        }
      } catch {
        // Ignore errors, continue to next path
      }
    }

    return null;
  }

  private async detectFromRegistry(): Promise<string | null> {
    for (const regPath of REGISTRY_PATHS) {
      try {
        const { stdout } = await execAsync(`reg query "${regPath}" /v InstallPath`);
        const match = stdout.match(/InstallPath\s+REG_SZ\s+(.+)/);
        if (match && match[1]) {
          const installPath = match[1].trim();
          if (await this.isValidPath(installPath)) {
            return installPath;
          }
        }
      } catch {
        // Registry key not found, continue to next
      }
    }

    return null;
  }

  private async scanForGrimfallFolder(): Promise<string | null> {
    const searchRoots = [
      'C:\\Program Files',
      'C:\\Program Files (x86)',
      'C:\\Games',
      path.join(process.env.USERPROFILE || '', 'Documents'),
    ];

    for (const root of searchRoots) {
      try {
        if (!fs.existsSync(root)) continue;

        const entries = fs.readdirSync(root, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory()) {
            for (const name of GRIMFALL_FOLDER_NAMES) {
              if (entry.name.toLowerCase().includes(name.toLowerCase())) {
                const fullPath = path.join(root, entry.name);
                if (await this.isValidPath(fullPath)) {
                  return fullPath;
                }
              }
            }
          }
        }
      } catch {
        // Permission denied or other error, continue
      }
    }

    return null;
  }

  private async isValidPath(addonPath: string): Promise<boolean> {
    try {
      // Check if the path exists and has an AddOns folder
      const addonsFolder = path.join(addonPath, 'Interface', 'AddOns');
      return fs.existsSync(addonsFolder);
    } catch {
      return false;
    }
  }

  async detectAddonsFolder(basePath: string): Promise<string | null> {
    const possibleAddonsPaths = [
      path.join(basePath, 'Interface', 'AddOns'),
      path.join(basePath, '_retail_', 'Interface', 'AddOns'),
      path.join(basePath, '_classic_', 'Interface', 'AddOns'),
      path.join(basePath, 'AddOns'),
    ];

    for (const p of possibleAddonsPaths) {
      try {
        if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
          return p;
        }
      } catch {
        // Continue to next path
      }
    }

    return null;
  }
}