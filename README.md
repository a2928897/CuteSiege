# CuteSiege

直屏 2D 網頁生存遊戲。角色為原創可愛風格，不含未授權 IP 素材。

預設是單機模式，每局結束後進度保存在瀏覽器本機。只有開啟連網模式，才會把資料同步到伺服器。伺服器預期部署在 Azure Container Apps。

## 開發

需要 Node.js `^22.22.3 || ^24.15.0 || >=26.0.0`。

```bash
npm install
npm start
```

瀏覽器開啟 `http://localhost:4200/`。

若要在本機測試連網同步：

```bash
npm run start:api
```

開發伺服器會把 `/api` 轉到 `http://localhost:8080`。

## 操作

- 手機：左下虛擬搖桿移動
- 電腦：WASD 或方向鍵
- 右下角按鈕施放角色主動技能
- 武器自動攻擊
- 升級時三選一，可選武器或技能

每個角色有不同的生命、防禦、攻擊、移速，以及一招主動技能和一招被動技能。大廳點選角色即可查看技能說明。角色數量增加時，名冊會捲動，詳細資料仍顯示在目前選取的角色下方。

距離以角色身體為單位：1 身長是角色上場後的身高，1 身寬是正面寬度。同畫面敵人最多 50 個。

## 建置

```bash
npm run build
```

前端產物在 `dist/`。GitHub Pages 使用 `npm run build:pages`，發佈在 `https://a2928897.github.io/CuteSiege/`。

正式建置會註冊 Service Worker，並提供 `manifest.webmanifest`，可用瀏覽器安裝成 PWA。iPhone 請用分享選單加入主畫面。

API 映像：

```bash
docker build -t cutesiege-api ./server
```

Azure Container Apps 請用環境變數設定 `PORT`、`CORS_ORIGIN`、`DATA_DIR`。不要把金鑰或連線字串提交進倉庫。`public/config.json` 只放公開的 `apiBaseUrl`。

## 授權

MIT。請勿把金鑰、Token、帳密或其他機敏資料提交進這個倉庫。
