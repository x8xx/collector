// Collector - Content Script

(async function() {
  // 現在のページのプロファイルを取得
  const response = await chrome.runtime.sendMessage({
    type: 'GET_PROFILE',
    url: window.location.href
  });

  if (!response.success || !response.profile) {
    return; // このサイトのプロファイルがない場合は何もしない
  }

  const profile = response.profile;

  // 自動スクレイピングが有効な場合
  if (profile.autoScrape) {
    await scrapeWithProfile(profile);
  }
})();

// ポップアップからの手動スクレイピング指示を受信
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'MANUAL_SCRAPE') {
    scrapeWithProfile(message.profile)
      .then(data => sendResponse({ success: true, data }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'PREVIEW_SELECTOR') {
    const elements = document.querySelectorAll(message.selector);
    const results = Array.from(elements).map(el => ({
      text: el.textContent?.trim().slice(0, 100),
      tag: el.tagName.toLowerCase()
    }));
    sendResponse({ success: true, count: elements.length, results });
    return true;
  }
});

// プロファイルに基づいてスクレイピングを実行
async function scrapeWithProfile(profile) {
  const data = {};

  for (const field of profile.fields) {
    try {
      const elements = document.querySelectorAll(field.selector);

      if (field.multiple) {
        data[field.name] = Array.from(elements).map(el => extractValue(el, field));
      } else {
        const el = elements[0];
        data[field.name] = el ? extractValue(el, field) : null;
      }
    } catch (error) {
      console.error(`Error scraping field ${field.name}:`, error);
      data[field.name] = null;
    }
  }

  // サーバーに送信
  const response = await chrome.runtime.sendMessage({
    type: 'SCRAPE_DATA',
    data: data
  });

  if (!response.success) {
    throw new Error(response.error);
  }

  return data;
}

// 要素から値を抽出
function extractValue(element, field) {
  switch (field.extractType) {
    case 'text':
      return element.textContent?.trim() || '';
    case 'html':
      return element.innerHTML;
    case 'attribute':
      return element.getAttribute(field.attribute) || '';
    case 'href':
      return element.href || element.getAttribute('href') || '';
    case 'src':
      return element.src || element.getAttribute('src') || '';
    default:
      return element.textContent?.trim() || '';
  }
}
