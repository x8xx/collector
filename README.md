# Collector

サイトごとのプロファイルに基づいてWebページからデータを収集するChrome拡張機能。

## 機能

- **コードベースプロファイル**: サイトごとにJavaScriptでスクレイピングロジックを定義
- **自動データ収集**: ツイートのテキスト、画像、ユーザー情報を自動収集
- **画像保存**: MinIO（S3互換）に画像を自動アップロード
- **サーバー連携**: 収集したデータをAPIサーバー経由でPostgreSQLに保存
- **Health Check**: サーバーとの接続状態を監視（指数バックオフ対応）

## ディレクトリ構造

```
collctor/
├── extension/              # Chrome拡張機能
│   ├── manifest.json       # 拡張機能の設定
│   ├── background.js       # Service Worker（通信、アップロード）
│   ├── content.js          # コンテンツスクリプト
│   ├── profiles/           # サイト別プロファイル
│   │   └── twitter.com/
│   │       └── profile.js
│   └── popup/              # ポップアップUI
│       ├── popup.html
│       ├── popup.js
│       └── popup.css
├── server/                 # APIサーバー (Go + Gin)
│   ├── main.go
│   ├── go.mod
│   └── Dockerfile
├── db/                     # データベース
│   └── init/
│       └── 001_create_tables.sql
├── docker-compose.yml      # Docker設定
├── README.md
└── CLAUDE.md
```

## セットアップ

### 1. サービス起動

```bash
docker compose up -d --build
```

以下のサービスが起動します：
- **API Server**: http://localhost:3000
- **PostgreSQL**: localhost:5432
- **MinIO API**: http://localhost:9000
- **MinIO Console**: http://localhost:9001

### 2. Chrome拡張機能のインストール

1. Chromeで `chrome://extensions/` を開く
2. 「デベロッパーモード」を有効にする
3. 「パッケージ化されていない拡張機能を読み込む」をクリック
4. `extension` ディレクトリを選択

## 使い方

### Twitter/X でのデータ収集

1. https://x.com を開く
2. 拡張機能のアイコンをクリック
3. 「twitter.com」プロファイルをONにする
4. 自動的にツイートが収集され、サーバーに送信される

### 収集されるデータ

- ツイートID、テキスト、URL、タイムスタンプ
- ユーザー名、ハンドル
- 画像（MinIOにアップロード）
- アバター画像（MinIOの`avatar/`配下に保存）

## API仕様

### Health Check

```
GET /api/v1/health
```

### データ収集

```
POST /api/v1/collect
Content-Type: application/json

{
  "identifier": "1234567890",
  "data": "収集したデータ",
  "format": "raw",
  "profile": "twitter.com"
}
```

- `format`: `raw` | `url` | `file`

### ファイルアップロード

```
POST /api/v1/upload
Content-Type: multipart/form-data

file: (binary)
profile: twitter.com
path: 1234567890_0.jpg
```

## データベース

```bash
# 接続
psql -h localhost -p 5432 -U collector -d collector

# データ確認
SELECT * FROM collected_items ORDER BY created_at DESC LIMIT 10;

# ツイートID別に確認
SELECT * FROM collected_items WHERE identifier = '1234567890';
```

## MinIO

Console: http://localhost:9001
- User: collector
- Password: collector

ストレージ構造:
```
twitter.com/              # バケット
├── 1234567890_0.jpg     # ツイート画像
└── avatar/
    └── username.jpg     # アバター画像
```

## 開発

### 必要な環境

- Chrome / Chromium系ブラウザ
- Docker / Docker Compose

### デバッグ

- Background Script: `chrome://extensions/` → 「Service Worker」リンク
- Content Script: 対象ページの開発者ツール
- Popup: ポップアップを右クリック → 「検証」

### 新しいプロファイルの追加

1. `extension/profiles/{domain}/profile.js` を作成
2. `manifest.json` の `content_scripts` に追加
3. 拡張機能をリロード

## ライセンス

MIT
