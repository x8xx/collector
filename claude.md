# Collector プロジェクト

このプロジェクトに対するコミュニケーションは**日本語**で行ってください。

## プロジェクト概要

Webスクレイピング基盤システム。Chrome拡張機能でデータを収集し、サーバーに送信する。

## アーキテクチャ

```
[Webページ] → [Chrome拡張機能] → [APIサーバー] → [PostgreSQL / MinIO]
```

### コンポーネント

1. **Chrome拡張機能** (`extension/`)
   - Manifest V3ベース
   - Service Worker (`background.js`): サーバー通信、画像アップロード、Health Check
   - Content Script (`content.js`): プロファイル管理
   - Profile (`profiles/{domain}/profile.js`): サイト別スクレイピングロジック
   - Popup UI (`popup/`): ユーザーインターフェース

2. **APIサーバー** (`server/`)
   - Go + Gin (Docker)
   - モジュール: `github.com/x8xx/collector/server`
   - ポート: `http://localhost:3000`
   - エンドポイント:
     - `GET /api/v1/health`: ヘルスチェック
     - `POST /api/v1/collect`: データ収集
     - `POST /api/v1/upload`: ファイルアップロード

3. **データベース** (`db/`)
   - PostgreSQL 18 (Docker)
   - 接続情報: `collector:collector@localhost:5432/collector`

4. **オブジェクトストレージ** (MinIO)
   - S3互換ストレージ（画像保存用）
   - API: `http://localhost:9000`
   - Console: `http://localhost:9001`
   - 認証: `collector:collector`
   - バケット: プロファイル名がバケット名になる

## プロファイル仕様

サイトごとにJavaScriptファイルで定義するコードベースのプロファイル。

### 配置場所
```
extension/profiles/{domain}/profile.js
```

### 必須インターフェース
```javascript
const Profile = {
  name: 'domain.com',           // プロファイル名
  isApplicable() { ... },       // このページで有効か
  async scrape() { ... },       // スクレイピング実行
  stop() { ... }                // 停止処理
};

window.CollectorProfiles['domain.com'] = Profile;
```

### 実装例 (twitter.com)
- 新規ポストボタンの自動クリック（2秒間隔）
- ホームボタンの定期クリック（10-30秒ランダム間隔）
- ツイートデータ収集（テキスト、画像、ユーザー情報）

## Health Check仕様

Chrome拡張がサーバーの状態を監視する機能。

- **エンドポイント**: `GET /api/v1/health`
- **通常間隔**: 10秒
- **指数バックオフ**: 通信失敗時は間隔を2倍に増加（最大5分）
- **復旧時**: 間隔を10秒にリセット

## データベーススキーマ

### collected_items テーブル

| カラム | 型 | 説明 |
|--------|------|------|
| id | SERIAL | 主キー |
| identifier | VARCHAR(255) | データ識別子（ツイートIDなど） |
| data | TEXT | 収集したデータ |
| format | ENUM('raw', 'url', 'file') | データ形式 |
| profile | VARCHAR(255) | プロファイル名 |
| created_at | TIMESTAMP | 作成日時 |

### format種別
- `raw`: JSONなどの生データ
- `url`: URLデータ
- `file`: MinIOにアップロードしたファイルパス

## MinIOストレージ構造

```
{profile}/                    # バケット（プロファイル名）
├── {tweet_id}_0.jpg         # ツイート画像
├── {tweet_id}_1.jpg
└── avatar/                  # アバター画像
    └── {handle}.jpg
```

## 開発ガイドライン

- コードのコメントは日本語で記述可
- コミットメッセージは日本語または英語
- 新機能追加時はREADME.mdも更新すること
- **新たな仕様が追加されたらCLAUDE.mdを更新すること**

## 起動方法

```bash
# 全サービス起動
docker compose up -d --build

# DB確認
psql -h localhost -p 5432 -U collector -d collector
```
