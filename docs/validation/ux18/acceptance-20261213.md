# UX18 成圖畫布與近期生成驗收 · 2026-12-13

[Roadmap](../../planning/roadmap.md#ux18) · [變更摘要](../../history/changelog.md#ux18) · [操作說明](../../features/artwork-library.md#使用) · [畫布瀏覽器案例](../../../frontend/tests/result-stage.spec.ts)

Windows Chrome 使用正式前端建置、隔離的 FastAPI 資料庫與模擬引擎。畫面中的色塊是合成測試圖，方便比對不同任務的尺寸和方向。本次未執行實機 GPU 推論。

## 逐項結果

| 項目 | 操作與結果 |
| --- | --- |
| UX18-01 [實際倍率](fit.png) | 以 2048 × 1280 橫圖、360 × 640 直圖及 64 × 64 小圖核對解碼尺寸、顯示寬高與倍率。表單設定不同時仍按原圖計算。點倍率回到原寸，雙擊可切回符合畫布。視窗縮放、全螢幕及換圖後重新核對。 |
| UX18-02 平移與換圖 | 放大後拖曳 60 × 35 像素，核對捲動距離，放開或取消指標後停止。方向鍵事件限於畫布內，避開欄位、選單、組字、遮罩和彈窗。單張、第一張及最後一張均不循環。全螢幕連切時忽略延遲圖片，讀取失敗不殘留下載或收藏入口，重試同一輸出成功。 |
| UX18-03 [匯入並收藏](confirm.png) | 比對資訊、完整 Seed、下載檔名與原始位元組。第二張按星號後取消沒有寫入，連按確認只匯入一次。等待時切到第一張，收藏失敗提示仍屬於第二張。重試只送出收藏更新。另驗證修訂衝突重讀、開啟對應作品及從作品庫返回。 |
| UX18-04 [九筆任務與缺縮圖](nine.png) | 逐筆比對未匯入及已入庫離線重開的排序、選取與縮圖。首次載入只讀一張原圖，缺縮圖顯示任務短碼。多輸出按序列出。「查看全部」聚焦原任務，可從另一筆歷史紀錄回到該張成圖。390px 窄視窗檢查選取可見性，另以 axe 檢查畫布和近期列。 |
| UX18-05 [空畫布](empty.png)與[新任務進度](progress.png) | 空畫布可前往起始配方與素材，未新增生成請求。預覽舊圖時核對排隊、執行中 42%、失敗、未知與待確認提交，保留恢復入口。已保存原圖遺失且引擎離線時提示檢查備份，可切至其他任務。 |

## 檢查範圍

前端 `npm run build`、`npm run lint`、`npm run format:check`、`npm test` 通過。瀏覽器案例分批執行，依檔名與案例名稱去重並計入修正後重驗，154 項通過，包含[空庫創作、離線、作品管理及還原](../../../frontend/journey-tests/isolated-journey.spec.ts)。未執行全部瀏覽器測試。

測試期間修正窄視窗切圖後狀態文字擠出縮圖的問題。另將 FLUX 缺件測試的初始清單隔離，避免其他案例先登記元件後改變驗收條件。後端結果、作品整理、下載與作品庫測試共 23 項通過。

在 `frontend` 使用已安裝的 Chrome 重驗核心案例及隔離旅程。

```powershell
$env:ATELIER_BROWSER_CHANNEL="chrome"
npm run test:browser -- result-stage.spec.ts
npm run test:browser -- --config playwright.journey.config.ts
```

後端於專案根目錄啟用虛擬環境後執行 `python -m unittest backend.test_job_results backend.test_artwork_organization backend.test_artwork_downloads backend.test_gallery`。
