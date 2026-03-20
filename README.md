# Collector

サイトごとのプロファイルに基づいてWebページからデータを収集するChrome拡張機能。

## 機能

- **プロファイルベースのスクレイピング**: サイトごとにCSSセレクタを定義してデータを収集
- **柔軟なデータ抽出**: テキスト、HTML、属性値、href、srcなど様々な形式に対応
- **自動/手動スクレイピング**: ページ読み込み時の自動実行または手動実行を選択可能
- **サーバー連携**: 収集したデータをAPIサーバーに送信
- **Health Check**: サーバーとの接続状態を監視（指数バックオフ対応）

## ディレクトリ構造

```
collctor/
├── extension/           # Chrome拡張機能
│   ├── manifest.json    # 拡張機能の設定
│   ├── background.js    # Service Worker
│   ├── content.js       # コンテンツスクリプト
│   ├── popup/           # ポップアップUI
│   │   ├── popup.html
│   │   ├── popup.js
│   │   └── popup.css
│   └── icons/           # アイコン（要追加）
├── server/              # APIサーバー (Go + Gin)
│   ├── main.go
│   ├── go.mod
│   └── go.sum
├── db/                  # データベース
│   └── init/            # 初期化SQL
│       └── 001_create_tables.sql
├── docker-compose.yml   # Docker設定
├── README.md
└── claude.md
```

## インストール方法

### Chrome拡張機能

1. Chromeで `chrome://extensions/` を開く
2. 「デベロッパーモード」を有効にする
3. 「パッケージ化されていない拡張機能を読み込む」をクリック
4. `extension` ディレクトリを選択

### データベース

```bash
docker compose up -d
```

PostgreSQL 18がポート5432で起動します。

接続情報:
- Host: localhost
- Port: 5432
- User: collector
- Password: collector
- Database: collector

### サーバー

```bash
cd server
go run main.go
```

ポート3000で起動します。

## 使い方

### プロファイルの作成

1. 収集したいサイトを開く
2. 拡張機能のアイコンをクリック
3. 「プロファイル作成」をクリック
4. フィールドを追加:
   - **フィールド名**: データの識別名
   - **CSSセレクタ**: 取得する要素のセレクタ
   - **抽出タイプ**: text / html / attribute / href / src
   - **複数**: 複数要素を配列として取得する場合はチェック
5. 「保存」をクリック

### スクレイピングの実行

- **手動実行**: ポップアップの「スクレイピング実行」ボタンをクリック
- **自動実行**: プロファイル編集で「自動スクレイピング」にチェック

### サーバー設定

ポップアップの「設定」からサーバーURLを設定できます。

デフォルト: `http://localhost:3000/api/collect`

## API仕様

### Health Check

```
GET /api/v1/health
```

レスポンス:
```json
{
  "status": "ok"
}
```

### データ収集

```
POST /api/v1/collector
```

リクエスト:
```json
{
  "identifier": "unique-id-123",
  "data": "収集したデータ",
  "format": "raw",
  "profile": "example.com"
}
```

レスポンス:
```json
{
  "id": 1,
  "message": "Data collected successfully"
}
```

- `format`: `raw` または `url`

## 開発

### 必要な環境

- Chrome / Chromium系ブラウザ
- Go 1.21以上
- Docker / Docker Compose

### デバッグ

- Background Script: `chrome://extensions/` → 「Service Worker」リンクをクリック
- Content Script: 対象ページの開発者ツールで確認
- Popup: ポップアップを右クリック → 「検証」

## ライセンス

MIT
