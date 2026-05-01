// filepath: src/renderer/scripts/app.js
// Grimfall Addon Manager - Renderer Script

// State
let currentPath = null;
let addons = [];
let monitoredRepos = [];
let updateRepo = null;

// DOM Elements
const elements = {
  // Tabs
  navTabs: document.querySelectorAll('.nav-tab'),
  tabContents: document.querySelectorAll('.tab-content'),
  
  // Path
  currentPath: document.getElementById('current-path'),
  setPathBtn: document.getElementById('set-path-btn'),
  pathModal: document.getElementById('path-modal'),
  pathInput: document.getElementById('path-input'),
  browsePathBtn: document.getElementById('browse-path-btn'),
  detectPathBtn: document.getElementById('detect-path-btn'),
  savePathBtn: document.getElementById('save-path-btn'),
  cancelPathBtn: document.getElementById('cancel-path-btn'),
  
  // Addons
  addonList: document.getElementById('addon-list'),
  refreshAddonsBtn: document.getElementById('refresh-addons-btn'),
  
  // Repos
  repoList: document.getElementById('repo-list'),
  addRepoBtn: document.getElementById('add-repo-btn'),
  repoModal: document.getElementById('repo-modal'),
  repoInput: document.getElementById('repo-input'),
  saveRepoBtn: document.getElementById('save-repo-btn'),
  cancelRepoBtn: document.getElementById('cancel-repo-btn'),
  
  // Settings
  updateRepoInput: document.getElementById('update-repo-input'),
  saveUpdateRepoBtn: document.getElementById('save-update-repo-btn'),
  autoCheckCheckbox: document.getElementById('auto-check-checkbox'),
  
  // Updates
  checkUpdatesBtn: document.getElementById('check-updates-btn'),
  updateModal: document.getElementById('update-modal'),
  updateMessage: document.getElementById('update-message'),
  downloadUpdateBtn: document.getElementById('download-update-btn'),
  closeUpdateBtn: document.getElementById('close-update-btn'),
  
  // Status
  statusMessage: document.getElementById('status-message'),
  updateStatus: document.getElementById('update-status'),
};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  console.log('Initializing Grimfall Addon Manager...');
  
  await loadConfig();
  await checkForManagerUpdate();
  setupEventListeners();
  
  setStatus('Ready');
});

// Load configuration
async function loadConfig() {
  try {
    // Load Grimfall path
    currentPath = await window.api.getGrimfallPath();
    updatePathDisplay(currentPath);
    
    // Load addons if path is set
    if (currentPath) {
      await scanAddons();
    }
    
    // Load monitored repos
    monitoredRepos = await window.api.getMonitoredRepos();
    renderRepoList();
    
    // Load update repo
    updateRepo = await window.api.getUpdateRepo();
    if (updateRepo) {
      elements.updateRepoInput.value = updateRepo;
    }
  } catch (error) {
    console.error('Error loading config:', error);
    setStatus('Error loading configuration');
  }
}

// Setup event listeners
function setupEventListeners() {
  // Tab navigation
  elements.navTabs.forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
  
  // Path modal
  elements.setPathBtn.addEventListener('click', () => openModal('path-modal'));
  elements.browsePathBtn.addEventListener('click', browseForPath);
  elements.detectPathBtn.addEventListener('click', detectPath);
  elements.savePathBtn.addEventListener('click', savePath);
  elements.cancelPathBtn.addEventListener('click', () => closeModal('path-modal'));
  
  // Addons
  elements.refreshAddonsBtn.addEventListener('click', scanAddons);
  
  // Repo modal
  elements.addRepoBtn.addEventListener('click', () => openModal('repo-modal'));
  elements.saveRepoBtn.addEventListener('click', saveRepo);
  elements.cancelRepoBtn.addEventListener('click', () => closeModal('repo-modal'));
  
  // Settings
  elements.saveUpdateRepoBtn.addEventListener('click', saveUpdateRepo);
  
  // Updates
  elements.checkUpdatesBtn.addEventListener('click', checkAllUpdates);
  elements.downloadUpdateBtn.addEventListener('click', downloadManagerUpdate);
  elements.closeUpdateBtn.addEventListener('click', () => closeModal('update-modal'));
}

// Tab switching
function switchTab(tabId) {
  elements.navTabs.forEach(tab => {
    tab.classList.toggle('active', tab.dataset.tab === tabId);
  });
  
  elements.tabContents.forEach(content => {
    content.classList.toggle('active', content.id === `tab-${tabId}`);
  });
}

// Path functions
function updatePathDisplay(path) {
  const pathText = elements.currentPath.querySelector('.path-text');
  if (path) {
    pathText.textContent = path;
    pathText.style.color = 'var(--text-primary)';
  } else {
    pathText.textContent = 'Not configured';
    pathText.style.color = 'var(--text-muted)';
  }
}

async function browseForPath() {
  const result = await window.api.showOpenDialog({
    properties: ['openDirectory'],
    title: 'Select Grimfall Installation Folder',
  });
  
  if (!result.canceled && result.filePaths.length > 0) {
    elements.pathInput.value = result.filePaths[0];
  }
}

async function detectPath() {
  setStatus('Detecting Grimfall path...');
  
  const detectedPath = await window.api.detectGrimfallPath();
  
  if (detectedPath) {
    elements.pathInput.value = detectedPath;
    setStatus('Path detected');
  } else {
    setStatus('Could not auto-detect path');
  }
}

async function savePath() {
  const newPath = elements.pathInput.value.trim();
  
  if (!newPath) {
    setStatus('Please enter a valid path');
    return;
  }
  
  setStatus('Saving path...');
  
  const success = await window.api.setGrimfallPath(newPath);
  
  if (success) {
    currentPath = newPath;
    updatePathDisplay(currentPath);
    closeModal('path-modal');
    await scanAddons();
    setStatus('Path saved');
  } else {
    setStatus('Error saving path');
  }
}

// Addon functions
async function scanAddons() {
  if (!currentPath) {
    setStatus('Please set Grimfall path first');
    return;
  }
  
  setStatus('Scanning addons...');
  
  try {
    addons = await window.api.scanAddons();
    renderAddonList();
    setStatus(`Found ${addons.length} addons`);
  } catch (error) {
    console.error('Error scanning addons:', error);
    setStatus('Error scanning addons');
  }
}

function renderAddonList() {
  if (addons.length === 0) {
    elements.addonList.innerHTML = `
      <div class="empty-state">
        <p>No addons found. Set the Grimfall path to scan for addons.</p>
      </div>
    `;
    return;
  }
  
  elements.addonList.innerHTML = addons.map(addon => `
    <div class="addon-card">
      <div class="addon-info">
        <div class="addon-name">${escapeHtml(addon.title)}</div>
        <div class="addon-meta">
          <span class="addon-version">v${escapeHtml(addon.version)}</span>
          <span>by ${escapeHtml(addon.author)}</span>
        </div>
      </div>
      <div class="addon-actions">
        <button class="btn btn-secondary btn-small" onclick="checkAddonUpdate('${escapeHtml(addon.folderName)}')">
          Check Update
        </button>
      </div>
    </div>
  `).join('');
}

async function checkAddonUpdate(addonName) {
  setStatus(`Checking update for ${addonName}...`);
  // TODO: Implement addon-specific update checking
  setStatus('Update check not yet implemented for individual addons');
}

// Repo functions
function renderRepoList() {
  if (monitoredRepos.length === 0) {
    elements.repoList.innerHTML = `
      <div class="empty-state">
        <p>No repositories monitored. Add a GitHub repo to track updates.</p>
      </div>
    `;
    return;
  }
  
  elements.repoList.innerHTML = monitoredRepos.map(repo => `
    <div class="repo-card">
      <div class="repo-info">
        <div class="repo-name">${extractRepoName(repo)}</div>
        <div class="repo-url">${escapeHtml(repo)}</div>
      </div>
      <div class="repo-status">
        <span class="update-badge up-to-date">Up to date</span>
        <button class="btn btn-icon" onclick="removeRepo('${escapeHtml(repo)}')" title="Remove">✕</button>
      </div>
    </div>
  `).join('');
}

async function saveRepo() {
  const repoUrl = elements.repoInput.value.trim();
  
  if (!repoUrl) {
    setStatus('Please enter a repository URL');
    return;
  }
  
  // Basic URL validation
  if (!repoUrl.includes('github.com')) {
    setStatus('Please enter a valid GitHub repository URL');
    return;
  }
  
  const success = await window.api.addGitHubRepo(repoUrl);
  
  if (success) {
    monitoredRepos = await window.api.getMonitoredRepos();
    renderRepoList();
    closeModal('repo-modal');
    elements.repoInput.value = '';
    setStatus('Repository added');
  } else {
    setStatus('Error adding repository');
  }
}

async function removeRepo(repoUrl) {
  const success = await window.api.removeGitHubRepo(repoUrl);
  
  if (success) {
    monitoredRepos = await window.api.getMonitoredRepos();
    renderRepoList();
    setStatus('Repository removed');
  }
}

// Settings functions
async function saveUpdateRepo() {
  const repoUrl = elements.updateRepoInput.value.trim();
  
  if (repoUrl && !repoUrl.includes('github.com')) {
    setStatus('Please enter a valid GitHub repository URL');
    return;
  }
  
  const success = await window.api.setUpdateRepo(repoUrl);
  
  if (success) {
    updateRepo = repoUrl;
    setStatus('Update repository saved');
  } else {
    setStatus('Error saving update repository');
  }
}

// Update functions
async function checkForManagerUpdate() {
  if (!updateRepo) {
    return;
  }
  
  try {
    const updateInfo = await window.api.checkForManagerUpdate();
    
    if (updateInfo && updateInfo.hasUpdate) {
      elements.updateMessage.textContent = `Version ${updateInfo.latestVersion} is available. Current version: ${updateInfo.currentVersion}`;
      openModal('update-modal');
    }
  } catch (error) {
    console.error('Error checking for manager update:', error);
  }
}

async function checkAllUpdates() {
  setStatus('Checking for updates...');
  
  for (const repo of monitoredRepos) {
    try {
      const releaseInfo = await window.api.checkForUpdates(repo);
      if (releaseInfo) {
        console.log(`Update available for ${repo}: ${releaseInfo.tag_name}`);
      }
    } catch (error) {
      console.error(`Error checking updates for ${repo}:`, error);
    }
  }
  
  setStatus('Update check complete');
}

async function downloadManagerUpdate() {
  setStatus('Downloading update...');
  
  const success = await window.api.downloadManagerUpdate('latest');
  
  if (success) {
    setStatus('Update downloaded. Restart to apply.');
    closeModal('update-modal');
  } else {
    setStatus('Error downloading update');
  }
}

// Utility functions
function openModal(modalId) {
  document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.remove('active');
}

function setStatus(message) {
  elements.statusMessage.textContent = message;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function extractRepoName(url) {
  const match = url.match(/github\.com\/([^\/]+)\/([^\/]+)/);
  return match ? `${match[1]}/${match[2]}` : url;
}

// Make functions available globally
window.checkAddonUpdate = checkAddonUpdate;
window.removeRepo = removeRepo;