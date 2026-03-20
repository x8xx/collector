// Collector - Background Service Worker

const DEFAULT_BASE_URL = 'http://localhost:3000';

// Health Check設定
const HEALTH_CHECK_INTERVAL = 10 * 1000; // 10秒
const MAX_BACKOFF_INTERVAL = 5 * 60 * 1000; // 最大5分

let healthCheckTimeoutId = null;
let currentInterval = HEALTH_CHECK_INTERVAL;
let isServerHealthy = false;

// プロファイルの初期化
chrome.runtime.onInstalled.addListener(async () => {
  const { profiles } = await chrome.storage.local.get('profiles');
  if (!profiles) {
    await chrome.storage.local.set({
      profiles: {},
      serverUrl: DEFAULT_BASE_URL
    });
  }
  startHealthCheck();
});

// Service Worker起動時にもHealth Checkを開始
startHealthCheck();

// コンテンツスクリプトからのメッセージを受信
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SCRAPE_DATA') {
    handleScrapeData(message.data, sender.tab)
      .then(result => sendResponse({ success: true, result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // 非同期レスポンスのため
  }

  if (message.type === 'GET_PROFILE') {
    getProfileForUrl(message.url)
      .then(profile => sendResponse({ success: true, profile }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'SAVE_PROFILE') {
    saveProfile(message.domain, message.profile)
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'GET_SERVER_HEALTH') {
    sendResponse({ success: true, healthy: isServerHealthy });
    return true;
  }

  if (message.type === 'SEND_COLLECTED_DATA') {
    sendCollectedData(message.data)
      .then(result => sendResponse({ success: true, result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'UPLOAD_IMAGE') {
    uploadImage(message.imageUrl, message.profile, message.filename, message.isAvatar, message.identifier)
      .then(result => sendResponse({ success: true, result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

// スクレイピングデータをサーバーに送信
async function handleScrapeData(data, tab) {
  const { serverUrl } = await chrome.storage.local.get('serverUrl');
  const baseUrl = serverUrl || DEFAULT_BASE_URL;

  const payload = {
    url: tab.url,
    title: tab.title,
    timestamp: new Date().toISOString(),
    data: data
  };

  const response = await fetch(`${baseUrl}/api/v1/collect`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Server responded with ${response.status}`);
  }

  return await response.json();
}

// URLに対応するプロファイルを取得
async function getProfileForUrl(url) {
  const { profiles } = await chrome.storage.local.get('profiles');
  const domain = new URL(url).hostname;

  // 完全一致
  if (profiles[domain]) {
    return profiles[domain];
  }

  // ワイルドカードマッチ
  for (const pattern of Object.keys(profiles)) {
    if (pattern.startsWith('*.')) {
      const baseDomain = pattern.slice(2);
      if (domain.endsWith(baseDomain)) {
        return profiles[pattern];
      }
    }
  }

  return null;
}

// プロファイルを保存
async function saveProfile(domain, profile) {
  const { profiles } = await chrome.storage.local.get('profiles');
  profiles[domain] = profile;
  await chrome.storage.local.set({ profiles });
}

// 収集データをサーバーに送信
async function sendCollectedData(data) {
  const { serverUrl } = await chrome.storage.local.get('serverUrl');
  const baseUrl = serverUrl || DEFAULT_BASE_URL;
  const url = `${baseUrl}/api/v1/collect`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(data)
  });

  if (!response.ok) {
    throw new Error(`Server responded with ${response.status}`);
  }

  return await response.json();
}

// 画像をアップロード
async function uploadImage(imageUrl, profile, filename, isAvatar = false, identifier = null) {
  const { serverUrl } = await chrome.storage.local.get('serverUrl');
  const baseUrl = serverUrl || DEFAULT_BASE_URL;
  const uploadUrl = `${baseUrl}/api/v1/upload`;
  const collectUrl = `${baseUrl}/api/v1/collect`;

  // 画像をfetch
  const imageResponse = await fetch(imageUrl);
  if (!imageResponse.ok) {
    throw new Error(`Failed to fetch image: ${imageResponse.status}`);
  }

  const blob = await imageResponse.blob();
  const ext = getExtensionFromMimeType(blob.type);
  // アバターはavatar/配下に保存
  const objectPath = isAvatar ? `avatar/${filename}${ext}` : `${filename}${ext}`;

  // FormDataを作成
  const formData = new FormData();
  formData.append('file', blob, objectPath);
  formData.append('profile', profile);
  formData.append('path', objectPath);

  // アップロード
  const uploadResponse = await fetch(uploadUrl, {
    method: 'POST',
    body: formData
  });

  if (!uploadResponse.ok) {
    throw new Error(`Failed to upload: ${uploadResponse.status}`);
  }

  const uploadResult = await uploadResponse.json();

  // アバター以外はcollectにもPOST
  if (!isAvatar) {
    const collectResponse = await fetch(collectUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        identifier: identifier || filename,
        data: objectPath,
        format: 'file',
        profile: profile
      })
    });

    if (!collectResponse.ok) {
      throw new Error(`Failed to collect: ${collectResponse.status}`);
    }
  }

  return uploadResult;
}

// MIMEタイプから拡張子を取得
function getExtensionFromMimeType(mimeType) {
  const map = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
  };
  return map[mimeType] || '.bin';
}

// Health Check開始
function startHealthCheck() {
  if (healthCheckTimeoutId) {
    clearTimeout(healthCheckTimeoutId);
  }
  scheduleHealthCheck();
}

// 次のHealth Checkをスケジュール
function scheduleHealthCheck() {
  healthCheckTimeoutId = setTimeout(async () => {
    await performHealthCheck();
    scheduleHealthCheck();
  }, currentInterval);
}

// Health Checkを実行
async function performHealthCheck() {
  const { serverUrl } = await chrome.storage.local.get('serverUrl');
  const baseUrl = serverUrl
    ? serverUrl.replace(/\/api\/.*$/, '')
    : DEFAULT_BASE_URL;
  const healthUrl = `${baseUrl}/api/v1/health`;

  try {
    const response = await fetch(healthUrl, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    if (response.ok) {
      onHealthCheckSuccess();
    } else {
      onHealthCheckFailure();
    }
  } catch (error) {
    onHealthCheckFailure();
  }
}

// Health Check成功時
function onHealthCheckSuccess() {
  if (!isServerHealthy) {
    console.log('[Collector] Server is healthy');
  }
  isServerHealthy = true;
  currentInterval = HEALTH_CHECK_INTERVAL;
}

// Health Check失敗時（指数バックオフ）
function onHealthCheckFailure() {
  if (isServerHealthy) {
    console.log('[Collector] Server connection lost, starting backoff');
  }
  isServerHealthy = false;
  currentInterval = Math.min(currentInterval * 2, MAX_BACKOFF_INTERVAL);
  console.log(`[Collector] Next health check in ${currentInterval / 1000}s`);
}

// サーバーの状態を取得
function getServerHealth() {
  return isServerHealthy;
}
