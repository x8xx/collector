// Collector - Background Service Worker

const DEFAULT_SERVER_URL = 'http://localhost:3000/api/collect';

// プロファイルの初期化
chrome.runtime.onInstalled.addListener(async () => {
  const { profiles } = await chrome.storage.local.get('profiles');
  if (!profiles) {
    await chrome.storage.local.set({
      profiles: {},
      serverUrl: DEFAULT_SERVER_URL
    });
  }
});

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
});

// スクレイピングデータをサーバーに送信
async function handleScrapeData(data, tab) {
  const { serverUrl } = await chrome.storage.local.get('serverUrl');
  const url = serverUrl || DEFAULT_SERVER_URL;

  const payload = {
    url: tab.url,
    title: tab.title,
    timestamp: new Date().toISOString(),
    data: data
  };

  const response = await fetch(url, {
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
