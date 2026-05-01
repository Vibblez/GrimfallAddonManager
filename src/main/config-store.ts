// filepath: src/main/config-store.ts
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import log from 'electron-log';

export class ConfigStore {
  private configPath: string;
  private config: Record<string, unknown>;

  constructor() {
    const userDataPath = app.getPath('userData');
    this.configPath = path.join(userDataPath, 'config.json');
    this.config = {};
    log.info('ConfigStore initialized, path:', this.configPath);
  }

  async load(): Promise<void> {
    try {
      if (fs.existsSync(this.configPath)) {
        const data = fs.readFileSync(this.configPath, 'utf-8');
        this.config = JSON.parse(data);
        log.info('Config loaded successfully');
      } else {
        log.info('No config file found, using defaults');
        this.config = this.getDefaults();
        await this.save();
      }
    } catch (error) {
      log.error('Error loading config:', error);
      this.config = this.getDefaults();
    }
  }

  async save(): Promise<void> {
    try {
      const dir = path.dirname(this.configPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
      log.info('Config saved successfully');
    } catch (error) {
      log.error('Error saving config:', error);
    }
  }

  private getDefaults(): Record<string, unknown> {
    return {
      grimfallPath: null,
      monitoredRepos: [],
      updateRepo: null,
      checkForUpdatesOnStartup: true,
      theme: 'dark',
    };
  }

  get(key: string): unknown {
    return this.config[key];
  }

  set(key: string, value: unknown): void {
    this.config[key] = value;
    this.save();
  }

  getAll(): Record<string, unknown> {
    return { ...this.config };
  }

  reset(): void {
    this.config = this.getDefaults();
    this.save();
  }
}