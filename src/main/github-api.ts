// filepath: src/main/github-api.ts
import { Octokit } from 'octokit';
import log from 'electron-log';

export interface ReleaseInfo {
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

export interface RepoInfo {
  owner: string;
  repo: string;
  url: string;
}

export class GitHubApi {
  private octokit: Octokit;

  constructor() {
    this.octokit = new Octokit();
    log.info('GitHub API client initialized');
  }

  parseRepoUrl(url: string): RepoInfo | null {
    // Handle various GitHub URL formats
    const patterns = [
      /github\.com\/([^\/]+)\/([^\/]+)/,
      /git@github\.com:([^\/]+)\/([^\/]+)\.git/,
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) {
        return {
          owner: match[1],
          repo: match[2].replace(/\.git$/, ''),
          url: url,
        };
      }
    }

    return null;
  }

  async getLatestRelease(repoUrl: string): Promise<ReleaseInfo | null> {
    const repoInfo = this.parseRepoUrl(repoUrl);
    if (!repoInfo) {
      log.error('Invalid repo URL:', repoUrl);
      return null;
    }

    try {
      log.info(`Fetching latest release for ${repoInfo.owner}/${repoInfo.repo}`);

      const response = await this.octokit.request('GET /repos/{owner}/{repo}/releases/latest', {
        owner: repoInfo.owner,
        repo: repoInfo.repo,
      });

      const release = response.data as unknown as ReleaseInfo;
      log.info(`Found release: ${release.tag_name}`);

      return release;
    } catch (error) {
      // Try tags endpoint if no releases
      try {
        log.info(`No releases found, checking tags for ${repoInfo.owner}/${repoInfo.repo}`);
        
        const tagResponse = await this.octokit.request('GET /repos/{owner}/{repo}/tags', {
          owner: repoInfo.owner,
          repo: repoInfo.repo,
          per_page: 1,
        });

        if (tagResponse.data.length > 0) {
          const latestTag = tagResponse.data[0];
          return {
            tag_name: latestTag.name,
            name: latestTag.name,
            body: '',
            html_url: `https://github.com/${repoInfo.owner}/${repoInfo.repo}/releases/tag/${latestTag.name}`,
            published_at: '',
            assets: [],
          };
        }
      } catch (tagError) {
        log.error('Error fetching tags:', tagError);
      }

      log.error('Error fetching release:', error);
      return null;
    }
  }

  async getReleaseByTag(repoUrl: string, tag: string): Promise<ReleaseInfo | null> {
    const repoInfo = this.parseRepoUrl(repoUrl);
    if (!repoInfo) {
      return null;
    }

    try {
      const response = await this.octokit.request('GET /repos/{owner}/{repo}/releases/tags/{tag}', {
        owner: repoInfo.owner,
        repo: repoInfo.repo,
        tag: tag,
      });

      return response.data as unknown as ReleaseInfo;
    } catch (error) {
      log.error('Error fetching release by tag:', error);
      return null;
    }
  }

  async downloadReleaseZip(repoUrl: string, destinationPath: string): Promise<string | null> {
    const repoInfo = this.parseRepoUrl(repoUrl);
    if (!repoInfo) {
      return null;
    }

    try {
      // Get the default branch archive
      const response = await this.octokit.request('GET /repos/{owner}/{repo}/zipball/{ref}', {
        owner: repoInfo.owner,
        repo: repoInfo.repo,
        ref: 'main',
      });

      // The URL to download from
      const downloadUrl = response.url;

      // We'll return this URL for the downloader to handle
      return downloadUrl;
    } catch (error) {
      log.error('Error getting download URL:', error);
      return null;
    }
  }

  async getRepoInfo(repoUrl: string): Promise<{ description: string; stars: number } | null> {
    const repoInfo = this.parseRepoUrl(repoUrl);
    if (!repoInfo) {
      return null;
    }

    try {
      const response = await this.octokit.request('GET /repos/{owner}/{repo}', {
        owner: repoInfo.owner,
        repo: repoInfo.repo,
      });

      return {
        description: response.data.description || '',
        stars: response.data.stargazers_count || 0,
      };
    } catch (error) {
      log.error('Error fetching repo info:', error);
      return null;
    }
  }
}