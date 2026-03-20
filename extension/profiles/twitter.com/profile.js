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
  // ツイート収集間隔（ミリ秒）
  COLLECT_INTERVAL: 3 * 1000,  // 3秒
};
// ================

const TwitterProfile = {
  name: 'twitter.com',
  matches: ['*://twitter.com/*', '*://x.com/*'],
  intervalId: null,
  homeTimeoutId: null,
  collectIntervalId: null,
  collectedTweetIds: new Set(),  // 収集済みツイートID

  // スクレイピング実行（プロファイル選択時に呼ばれる）
  async scrape() {
    // 既存のタイマーをクリア
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    if (this.homeTimeoutId) {
      clearTimeout(this.homeTimeoutId);
    }
    if (this.collectIntervalId) {
      clearInterval(this.collectIntervalId);
    }
    this.collectedTweetIds.clear();

    // 新規ポスト監視開始
    this.intervalId = setInterval(() => {
      this.checkAndClickNewPosts();
    }, CONFIG.WATCH_INTERVAL);

    // ホームクリック開始
    this.scheduleHomeClick();

    // ツイート収集開始
    this.collectIntervalId = setInterval(() => {
      this.collectTweets();
    }, CONFIG.COLLECT_INTERVAL);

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

  // ツイートを収集
  collectTweets() {
    const articles = document.querySelectorAll('article');
    let newCount = 0;

    for (const article of articles) {
      const tweet = this.extractTweetData(article);
      if (!tweet || !tweet.id) continue;

      // 既に収集済みならスキップ
      if (this.collectedTweetIds.has(tweet.id)) continue;

      this.collectedTweetIds.add(tweet.id);
      newCount++;

      // バックグラウンドに送信
      this.sendTweet(tweet);
    }

    if (newCount > 0) {
      console.log(`[TwitterProfile] Collected ${newCount} new tweets (total: ${this.collectedTweetIds.size})`);
    }
  },

  // ツイートを処理（画像アップロード + データ保存）
  async sendTweet(tweet) {
    try {
      const uploadedImages = [];

      // 画像をアップロード
      const images = tweet.images || [];
      for (let i = 0; i < images.length; i++) {
        const result = await this.uploadImage(images[i], `${tweet.id}_${i}`, false, tweet.id);
        if (result) uploadedImages.push(result);
      }

      // アバター画像をアップロード（avatar/配下に保存、collectには保存しない）
      let uploadedAvatar = null;
      if (tweet.avatar) {
        uploadedAvatar = await this.uploadImage(tweet.avatar, tweet.handle || 'unknown', true);
      }

      // ツイートデータをサーバーに送信
      const response = await chrome.runtime.sendMessage({
        type: 'SEND_COLLECTED_DATA',
        data: {
          identifier: tweet.id,
          data: JSON.stringify({
            ...tweet,
            uploadedImages,
            uploadedAvatar
          }),
          format: 'raw',
          profile: this.name
        }
      });

      if (response.success) {
        console.log(`[TwitterProfile] Tweet sent: ${tweet.id}`);
      } else {
        console.error(`[TwitterProfile] Failed to send tweet: ${response.error}`);
      }
    } catch (error) {
      console.error(`[TwitterProfile] Error sending tweet: ${error.message}`);
    }
  },

  // 画像をアップロード
  async uploadImage(imageUrl, filename, isAvatar = false, identifier = null) {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'UPLOAD_IMAGE',
        imageUrl,
        profile: this.name,
        filename,
        isAvatar,
        identifier: identifier || filename
      });
      return response.success ? response.result : null;
    } catch (error) {
      console.error(`[TwitterProfile] Failed to upload image: ${error.message}`);
      return null;
    }
  },

  // ツイートデータを抽出
  extractTweetData(article) {
    // ツイートURLからIDを取得
    const statusLink = article.querySelector('a[href*="/status/"]');
    const url = statusLink?.href || '';
    const idMatch = url.match(/\/status\/(\d+)/);
    const id = idMatch ? idMatch[1] : null;

    if (!id) return null;

    // テキスト本文
    const textEl = article.querySelector('[data-testid="tweetText"]');
    const text = textEl?.textContent || '';

    // ユーザー情報
    const userNameEl = article.querySelector('[data-testid="User-Name"]');
    const userNameText = userNameEl?.textContent || '';
    // ユーザー名とハンドルを分離（例: "表示名@handle · 1時間"）
    const handleMatch = userNameText.match(/@([\w]+)/);
    const handle = handleMatch ? handleMatch[1] : '';
    const displayName = userNameText.split('@')[0]?.trim() || '';

    // 画像URL（メディア画像のみ）
    const images = [...article.querySelectorAll('img[src*="pbs.twimg.com/media/"]')]
      .map(img => img.src);

    // アバター画像
    const avatarEl = article.querySelector('img[src*="pbs.twimg.com/profile_images/"]');
    const avatar = avatarEl?.src || '';

    // タイムスタンプ
    const timeEl = article.querySelector('time');
    const timestamp = timeEl?.getAttribute('datetime') || '';

    return {
      id,
      url,
      text,
      displayName,
      handle,
      avatar,
      images,
      timestamp,
    };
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
    if (this.collectIntervalId) {
      clearInterval(this.collectIntervalId);
      this.collectIntervalId = null;
    }
    this.collectedTweetIds.clear();
    console.log('[TwitterProfile] Stopped');
  }
};

// プロファイルを登録
if (typeof window.CollectorProfiles === 'undefined') {
  window.CollectorProfiles = {};
}
window.CollectorProfiles['twitter.com'] = TwitterProfile;
