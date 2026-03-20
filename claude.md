# Collector プロジェクト

このプロジェクトに対するコミュニケーションは**日本語**で行ってください。

## プロジェクト概要

Webスクレイピング基盤システム。Chrome拡張機能でデータを収集し、サーバーに送信する。

## アーキテクチャ

```
[Webページ] → [Chrome拡張機能] → [APIサーバー] → [データストア]
```

### コンポーネント

1. **Chrome拡張機能** (`extension/`)
   - Manifest V3ベース
   - Service Worker (`background.js`): プロファイル管理、サーバー通信、Health Check
   - Content Script (`content.js`): ページ内でのDOM操作、データ抽出
   - Popup UI (`popup/`): ユーザーインターフェース

2. **APIサーバー** (`server/`)
   - Go + Gin
   - モジュール: `github.com/x8xx/collector/server`
   - エンドポイント:
     - `GET /api/v1/health`: ヘルスチェック
     - `POST /api/v1/collector`: データ収集

3. **データベース** (`db/`)
   - PostgreSQL 18 (Docker)
   - 接続情報: `collector:collector@localhost:5432/collector`

## プロファイル仕様

サイトごとに定義するスクレイピング設定:

```javascript
{
  "autoScrape": boolean,     // ページ読み込み時に自動実行
  "fields": [
    {
      "name": string,        // フィールド名
      "selector": string,    // CSSセレクタ
      "extractType": "text" | "html" | "attribute" | "href" | "src",
      "attribute": string,   // extractType="attribute"の場合の属性名
      "multiple": boolean    // 複数要素を配列として取得
    }
  ]
}
```

## Health Check仕様

Chrome拡張がサーバーの状態を監視する機能。

- **エンドポイント**: `GET /api/v1/health`
- **通常間隔**: 10秒
- **指数バックオフ**: 通信失敗時は間隔を2倍に増加（最大5分）
- **復旧時**: 間隔を10秒にリセット

```
成功時: 10秒 → 10秒 → 10秒 ...
失敗時: 10秒 → 20秒 → 40秒 → 80秒 → ... → 最大300秒
```

## データベーススキーマ

### collected_items テーブル

収集したデータを保存するテーブル。

| カラム | 型 | 説明 |
|--------|------|------|
| id | SERIAL | 主キー |
| identifier | VARCHAR(255) | データ識別子 |
| data | TEXT | 収集したデータ |
| format | ENUM('raw', 'url') | データ形式 |
| profile | VARCHAR(255) | プロファイル名 |
| created_at | TIMESTAMP | 作成日時 |

## 開発ガイドライン

- コードのコメントは日本語で記述可
- コミットメッセージは日本語または英語
- 新機能追加時はREADME.mdも更新すること
- **新たな仕様が追加されたらclaude.mdを更新すること**

## 今後の実装予定

- [ ] プロファイルのインポート/エクスポート
- [ ] スクレイピング結果のプレビュー機能
- [ ] スケジューリング機能
