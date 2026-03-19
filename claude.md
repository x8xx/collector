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
   - Service Worker (`background.js`): プロファイル管理、サーバー通信
   - Content Script (`content.js`): ページ内でのDOM操作、データ抽出
   - Popup UI (`popup/`): ユーザーインターフェース

2. **APIサーバー** (未実装)
   - 収集データの受信エンドポイント
   - データの永続化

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

## 開発ガイドライン

- コードのコメントは日本語で記述可
- コミットメッセージは日本語または英語
- 新機能追加時はREADME.mdも更新すること

## 今後の実装予定

- [ ] APIサーバーの実装
- [ ] データの永続化（DB）
- [ ] プロファイルのインポート/エクスポート
- [ ] スクレイピング結果のプレビュー機能
- [ ] スケジューリング機能
