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
- 武器自動攻擊
- 升級時三選一，可選武器或技能

同畫面敵人最多 50 個。

## 建置

```bash
npm run build
```

前端產物在 `dist/`。API 映像：

```bash
docker build -t cutesiege-api ./server
```

Azure Container Apps 請用環境變數設定 `PORT`、`CORS_ORIGIN`、`DATA_DIR`。不要把金鑰或連線字串提交進倉庫。`public/config.json` 只放公開的 `apiBaseUrl`。

## 授權

MIT。請勿把金鑰、Token、帳密或其他機敏資料提交進這個倉庫。
