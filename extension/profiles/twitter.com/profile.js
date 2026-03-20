// Profile: twitter.com

// ===== 設定 =====
const CONFIG = {
  // 新規ポスト監視間隔（ミリ秒）
  WATCH_INTERVAL: 2 * 1000,  // 2秒
  // 検出するテキストパターン
  POST_BUTTON_PATTERN: /件のポストを表示/,
  // ホームクリック間隔（ミリ秒）
  HOME_CLICK_MIN: 10 * 1000,  // 10秒
  HOME_CLICK_MAX: 30 * 1000,  // 30秒
  // ホームボタンのテキスト
  HOME_BUTTON_TEXT: 'ホーム',
};
// ================

const TwitterProfile = {
  name: 'twitter.com',
  matches: ['*://twitter.com/*', '*://x.com/*'],
  intervalId: null,
  homeTimeoutId: null,

  // スクレイピング実行（プロファイル選択時に呼ばれる）
  async scrape() {
    // 既存のタイマーをクリア
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    if (this.homeTimeoutId) {
      clearTimeout(this.homeTimeoutId);
    }

    // 新規ポスト監視開始
    this.intervalId = setInterval(() => {
      this.checkAndClickNewPosts();
    }, CONFIG.WATCH_INTERVAL);

    // ホームクリック開始
    this.scheduleHomeClick();

    console.log('[TwitterProfile] Watching started');

    return {
      identifier: 'twitter-watch',
      data: 'Watching started',
      format: 'raw'
    };
  },

  // 新しいポストボタンを検出してクリック
  checkAndClickNewPosts() {
    const spans = document.querySelectorAll('span');

    for (const span of spans) {
      if (CONFIG.POST_BUTTON_PATTERN.test(span.textContent)) {
        // クリック可能な親要素を探す
        let clickable = span.closest('[role="button"]') || span.closest('button') || span.closest('a');

        // 見つからない場合は親を辿ってクリック可能な要素を探す
        if (!clickable) {
          let parent = span.parentElement;
          for (let i = 0; i < 5 && parent; i++) {
            if (parent.onclick || parent.tagName === 'BUTTON' || parent.tagName === 'A' || parent.getAttribute('role') === 'button') {
              clickable = parent;
              break;
            }
            parent = parent.parentElement;
          }
        }

        // それでも見つからなければspan自体をクリック
        (clickable || span).click();
        return;
      }
    }
  },

  // ホームクリックをスケジュール
  scheduleHomeClick() {
    const delay = CONFIG.HOME_CLICK_MIN + Math.random() * (CONFIG.HOME_CLICK_MAX - CONFIG.HOME_CLICK_MIN);
    this.homeTimeoutId = setTimeout(() => {
      this.clickHome();
      this.scheduleHomeClick();
    }, delay);
  },

  // 「ホーム」をクリック
  clickHome() {
    const spans = document.querySelectorAll('span');

    for (const span of spans) {
      if (span.textContent === CONFIG.HOME_BUTTON_TEXT) {
        // クリック可能な親要素を探す
        let clickable = span.closest('[role="button"]') || span.closest('button') || span.closest('a');

        // 見つからない場合は親を辿る
        if (!clickable) {
          let parent = span.parentElement;
          for (let i = 0; i < 5 && parent; i++) {
            if (parent.onclick || parent.tagName === 'BUTTON' || parent.tagName === 'A' || parent.getAttribute('role') === 'button') {
              clickable = parent;
              break;
            }
            parent = parent.parentElement;
          }
        }

        (clickable || span).click();
        return;
      }
    }
  },

  // プロファイルが有効かどうか（現在のページで実行可能か）
  isApplicable() {
    const hostname = window.location.hostname;
    return hostname === 'twitter.com' || hostname === 'x.com';
  },

  // 停止
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.homeTimeoutId) {
      clearTimeout(this.homeTimeoutId);
      this.homeTimeoutId = null;
    }
    console.log('[TwitterProfile] Stopped');
  }
};

// プロファイルを登録
if (typeof window.CollectorProfiles === 'undefined') {
  window.CollectorProfiles = {};
}
window.CollectorProfiles['twitter.com'] = TwitterProfile;
