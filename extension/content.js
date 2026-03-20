// Collector - Content Script

// プロファイルレジストリ
if (typeof window.CollectorProfiles === 'undefined') {
  window.CollectorProfiles = {};
}

// ページ読み込み時にアクティブなプロファイルをクリア（OFFにリセット）
chrome.storage.local.remove('activeProfile');

// ポップアップからのメッセージを受信
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_AVAILABLE_PROFILES') {
    const profiles = getAvailableProfiles();
    sendResponse({ success: true, profiles });
    return true;
  }

  if (message.type === 'RUN_PROFILE_SCRAPE') {
    runProfileScrape(message.profileName)
      .then(data => sendResponse({ success: true, data }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'STOP_PROFILE') {
    stopProfile(message.profileName);
    sendResponse({ success: true });
    return true;
  }
});

// プロファイルを停止
function stopProfile(profileName) {
  const profile = window.CollectorProfiles[profileName];
  if (profile && profile.stop) {
    profile.stop();
  }
}

// 現在のページで利用可能なプロファイルを取得
function getAvailableProfiles() {
  const availableProfiles = [];

  for (const [name, profile] of Object.entries(window.CollectorProfiles)) {
    if (profile.isApplicable && profile.isApplicable()) {
      availableProfiles.push(name);
    }
  }

  return availableProfiles;
}

// プロファイルを使用してスクレイピングを実行
async function runProfileScrape(profileName) {
  const profile = window.CollectorProfiles[profileName];

  if (!profile) {
    throw new Error(`Profile not found: ${profileName}`);
  }

  if (!profile.isApplicable()) {
    throw new Error(`Profile is not applicable to this page: ${profileName}`);
  }

  // プロファイルのscrape関数を実行
  const result = await profile.scrape();

  if (!result || !result.identifier) {
    throw new Error('Scrape returned invalid data');
  }

  // サーバーに送信
  const response = await chrome.runtime.sendMessage({
    type: 'SEND_COLLECTED_DATA',
    data: {
      identifier: result.identifier,
      data: result.data,
      format: result.format || 'raw',
      profile: profileName
    }
  });

  if (!response.success) {
    throw new Error(response.error);
  }

  return result;
}
