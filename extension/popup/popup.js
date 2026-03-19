// Collector - Popup Script

let currentDomain = '';
let currentProfile = null;

document.addEventListener('DOMContentLoaded', async () => {
  // 現在のタブの情報を取得
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;

  try {
    const url = new URL(tab.url);
    currentDomain = url.hostname;
    document.getElementById('domain').textContent = currentDomain;

    // プロファイルを読み込み
    await loadProfile();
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
  document.getElementById('create-profile').addEventListener('click', showEditor);
  document.getElementById('edit-profile').addEventListener('click', showEditor);
  document.getElementById('cancel-edit').addEventListener('click', hideEditor);
  document.getElementById('add-field').addEventListener('click', addField);
  document.getElementById('save-profile').addEventListener('click', saveProfile);
  document.getElementById('scrape-btn').addEventListener('click', runScrape);
  document.getElementById('save-settings').addEventListener('click', saveSettings);
}

async function loadProfile() {
  const response = await chrome.runtime.sendMessage({
    type: 'GET_PROFILE',
    url: `https://${currentDomain}/`
  });

  if (response.success && response.profile) {
    currentProfile = response.profile;
    showProfileView();
  } else {
    currentProfile = null;
    document.getElementById('no-profile').classList.remove('hidden');
    document.getElementById('has-profile').classList.add('hidden');
  }
}

function showProfileView() {
  document.getElementById('no-profile').classList.add('hidden');
  document.getElementById('has-profile').classList.remove('hidden');

  const fieldsList = document.getElementById('fields-list');
  fieldsList.innerHTML = '';

  for (const field of currentProfile.fields) {
    const div = document.createElement('div');
    div.className = 'field-item';
    div.innerHTML = `
      <span class="name">${field.name}</span>
      <span class="selector">${field.selector}</span>
    `;
    fieldsList.appendChild(div);
  }
}

function showEditor() {
  document.getElementById('profile-section').classList.add('hidden');
  document.getElementById('editor-section').classList.remove('hidden');

  const fieldsEditor = document.getElementById('fields-editor');
  fieldsEditor.innerHTML = '';

  if (currentProfile) {
    document.getElementById('auto-scrape').checked = currentProfile.autoScrape || false;
    for (const field of currentProfile.fields) {
      addField(field);
    }
  } else {
    document.getElementById('auto-scrape').checked = false;
    addField(); // 空のフィールドを1つ追加
  }
}

function hideEditor() {
  document.getElementById('profile-section').classList.remove('hidden');
  document.getElementById('editor-section').classList.add('hidden');
}

function addField(fieldData = null) {
  const template = document.getElementById('field-template');
  const clone = template.content.cloneNode(true);
  const fieldItem = clone.querySelector('.field-item');

  if (fieldData) {
    fieldItem.querySelector('.field-name').value = fieldData.name || '';
    fieldItem.querySelector('.field-selector').value = fieldData.selector || '';
    fieldItem.querySelector('.field-extract-type').value = fieldData.extractType || 'text';
    fieldItem.querySelector('.field-multiple').checked = fieldData.multiple || false;
    if (fieldData.attribute) {
      fieldItem.querySelector('.field-attribute').value = fieldData.attribute;
    }
  }

  // 抽出タイプの変更で属性入力を表示/非表示
  const extractType = fieldItem.querySelector('.field-extract-type');
  const attributeInput = fieldItem.querySelector('.field-attribute');
  extractType.addEventListener('change', () => {
    attributeInput.classList.toggle('hidden', extractType.value !== 'attribute');
  });
  if (fieldData?.extractType === 'attribute') {
    attributeInput.classList.remove('hidden');
  }

  // プレビューボタン
  fieldItem.querySelector('.preview-btn').addEventListener('click', async () => {
    const selector = fieldItem.querySelector('.field-selector').value;
    if (!selector) return;

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: 'PREVIEW_SELECTOR',
      selector: selector
    });

    if (response.success) {
      showStatus(`${response.count}件の要素が見つかりました`, 'info');
    }
  });

  // 削除ボタン
  fieldItem.querySelector('.remove-btn').addEventListener('click', () => {
    fieldItem.remove();
  });

  document.getElementById('fields-editor').appendChild(fieldItem);
}

async function saveProfile() {
  const fields = [];
  const fieldItems = document.querySelectorAll('#fields-editor .field-item');

  for (const item of fieldItems) {
    const name = item.querySelector('.field-name').value.trim();
    const selector = item.querySelector('.field-selector').value.trim();
    if (!name || !selector) continue;

    fields.push({
      name,
      selector,
      extractType: item.querySelector('.field-extract-type').value,
      attribute: item.querySelector('.field-attribute').value.trim() || undefined,
      multiple: item.querySelector('.field-multiple').checked
    });
  }

  if (fields.length === 0) {
    showStatus('少なくとも1つのフィールドを追加してください', 'error');
    return;
  }

  const profile = {
    autoScrape: document.getElementById('auto-scrape').checked,
    fields
  };

  const response = await chrome.runtime.sendMessage({
    type: 'SAVE_PROFILE',
    domain: currentDomain,
    profile
  });

  if (response.success) {
    currentProfile = profile;
    hideEditor();
    showProfileView();
    showStatus('プロファイルを保存しました', 'success');
  } else {
    showStatus('保存に失敗しました: ' + response.error, 'error');
  }
}

async function runScrape() {
  if (!currentProfile) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  try {
    showStatus('スクレイピング中...', 'info');

    const response = await chrome.tabs.sendMessage(tab.id, {
      type: 'MANUAL_SCRAPE',
      profile: currentProfile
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
