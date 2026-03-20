// Collector - Popup Script

let currentDomain = '';
let activeProfileName = null;

document.addEventListener('DOMContentLoaded', async () => {
  // 現在のタブの情報を取得
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;

  try {
    const url = new URL(tab.url);
    currentDomain = url.hostname;
    document.getElementById('domain').textContent = currentDomain;

    // アクティブなプロファイルを先に読み込み
    const { activeProfile } = await chrome.storage.local.get('activeProfile');
    if (activeProfile) {
      activeProfileName = activeProfile;
    }

    // 利用可能なプロファイルを取得（activeProfileNameが設定された後）
    await loadAvailableProfiles(tab.id);
  } catch (e) {
    showStatus('URLの解析に失敗しました', 'error');
  }

  // 設定を読み込み
  const { serverUrl } = await chrome.storage.local.get('serverUrl');
  if (serverUrl) {
    document.getElementById('server-url').value = serverUrl;
  }

  // イベントリスナーを設定
  setupEventListeners();
});

function setupEventListeners() {
  document.getElementById('save-settings').addEventListener('click', saveSettings);
}

async function loadAvailableProfiles(tabId) {
  try {
    // コンテンツスクリプトから利用可能なプロファイルを取得
    const response = await chrome.tabs.sendMessage(tabId, {
      type: 'GET_AVAILABLE_PROFILES'
    });

    if (response.success && response.profiles.length > 0) {
      renderProfileList(response.profiles);
    } else {
      document.getElementById('no-profiles').classList.remove('hidden');
    }
  } catch (e) {
    document.getElementById('no-profiles').classList.remove('hidden');
  }
}

function renderProfileList(profiles) {
  const listEl = document.getElementById('profile-list');
  listEl.innerHTML = '';

  for (const profileName of profiles) {
    const item = document.createElement('div');
    item.className = 'profile-item';

    const label = document.createElement('label');
    label.className = 'profile-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = profileName;
    checkbox.checked = activeProfileName === profileName;
    checkbox.addEventListener('change', (e) => toggleProfile(profileName, e.target.checked));

    const nameSpan = document.createElement('span');
    nameSpan.textContent = profileName;

    label.appendChild(checkbox);
    label.appendChild(nameSpan);
    item.appendChild(label);
    listEl.appendChild(item);
  }
}

async function toggleProfile(profileName, isOn) {
  if (isOn) {
    activeProfileName = profileName;
    await chrome.storage.local.set({ activeProfile: profileName });
    // ONにした時にスクレイピング開始
    await runScrape(profileName);
  } else {
    activeProfileName = null;
    await chrome.storage.local.remove('activeProfile');
    // OFFにした時にプロファイルを停止
    await stopProfile(profileName);
  }
}

async function stopProfile(profileName) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: 'STOP_PROFILE',
      profileName: profileName
    });
    showStatus('停止しました', 'info');
  } catch (error) {
    // エラーは無視
  }
}

async function runScrape(profileName) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  try {
    showStatus('スクレイピング中...', 'info');

    const response = await chrome.tabs.sendMessage(tab.id, {
      type: 'RUN_PROFILE_SCRAPE',
      profileName: profileName
    });

    if (response.success) {
      showStatus('データを送信しました', 'success');
    } else {
      showStatus('エラー: ' + response.error, 'error');
    }
  } catch (error) {
    showStatus('エラー: ' + error.message, 'error');
  }
}

async function saveSettings() {
  const serverUrl = document.getElementById('server-url').value.trim();
  await chrome.storage.local.set({ serverUrl });
  showStatus('設定を保存しました', 'success');
}

function showStatus(message, type) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = `status ${type}`;
  status.classList.remove('hidden');

  setTimeout(() => {
    status.classList.add('hidden');
  }, 3000);
}
