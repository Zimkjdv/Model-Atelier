# UX16 工作台共用操作驗收 · 2026-12-13

[變更摘要](../../history/changelog.md#ux16) · [簡潔工作台](checkpoint.png) · [模型預設](model.png) · [還原確認](reset.png) · [取樣側欄](sampling.png) · [窄視窗選圖](asset-picker.png)

Windows Chrome 操作 Vue 正式建置，使用隔離的 FastAPI 測試資料與模擬引擎。畫面中的純色方塊是測試圖片。390px 用於檢查窄視窗，未驗證觸控設備、實機 GPU 出圖或本機語言模型的翻譯品質。

## 逐項結果

| 項目 | 操作與結果 | 瀏覽器案例 |
| --- | --- | --- |
| UX16-01 流程與架構 | 五個流程與三種架構可往返。轉往 Checkpoint 前顯示限制，可取消。文字與重繪的提示詞、原圖及草稿狀態分開保留。完整模式仍可從架構列切換。 | [流程切換](../../../frontend/tests/compact-studio.spec.ts)、[深層連結](../../../frontend/tests/navigation.spec.ts)、[完整模式與窄視窗](../../../frontend/tests/studio-preview-alignment.spec.ts) |
| UX16-02 草稿與還原 | 從流程旁開啟草稿和相容性。保存、另存、載入及匯入預覽可用。匯入到另一流程時會提醒該流程的未保存變更，取消保留兩份輸入。還原僅重設目前表單，保存的草稿與近期成圖保留，未新增生成請求。 | [草稿、還原與固定欄位](../../../frontend/tests/compact-studio.spec.ts)、[匯入與取消](../../../frontend/tests/settings-transfer.spec.ts)、[專用格式](../../../frontend/tests/workflow-format-support.spec.ts) |
| UX16-03 圖文選模 | 滑鼠、Enter 與空白鍵皆能開啟選模。核對封面、替代圖、來源、搜尋、收藏、同名與不可用狀態。文生圖可看差異後取消或套用，重繪只換模型。 | [模型與預設](../../../frontend/tests/compact-studio.spec.ts) |
| UX16-04 提示詞與尺寸 | 核對編輯區展開與收合後的實際高度、字數、負面詞摘要、英文預覽與遲到回應。四種比例對應實際寬高，896 × 864 顯示 0.77 MP 及自訂，錯誤尺寸阻擋生成。 | [編輯區](../../../frontend/tests/settings-transfer.spec.ts)、[轉換與取消](../../../frontend/tests/prompt-converter.spec.ts)、[尺寸及焦點](../../../frontend/tests/compact-studio.spec.ts) |
| UX16-05 LoRA 與取樣 | 四個 LoRA 可排序、停用、分別調整模型與 CLIP 強度並保留負值。取消編輯會還原。取樣側欄核對取樣器、排程、步數、CFG、寬高及取消。隨機 Seed 和最大 64 位 Seed 通過，快捷鍵僅向目前工作台提交一次。 | [LoRA 與取樣](../../../frontend/tests/compact-studio.spec.ts)、[附加流程](../../../frontend/tests/flux-extensions.spec.ts)、[跨風格還原](../../../frontend/tests/workspace-ux14.spec.ts) |
| UX16-06 簡易創作與選圖 | 保留 16 個配方、兩項畫風任務、示範圖、上傳與參考程度。以 41 張素材驗證搜尋、用途、分頁、取消、焦點返回、遲到回應及原圖保留。確認時若素材已封存、缺圖或修訂不同，拒絕替換。還原配方、換 Seed 與帶入進階不會自動提交。 | [單圖與跨頁選取](../../../frontend/tests/simple-recipes.spec.ts)、[還原配方](../../../frontend/tests/simple-creation-acceptance.spec.ts)、[換 Seed 與帶入進階](../../../frontend/tests/simple-creation.spec.ts) |

## 檢查範圍

前端執行 `npm run build`、`npm run lint`、`npm run format:check`、`npm test`。瀏覽器分批執行 27 個測試檔，依檔名與案例名稱去重後，202 項均通過，包含修正後的針對性重驗。未執行全部 334 項。過程中修正切換風格後欄位或工具列消失、縮圖遮住名稱，以及提示詞展開高度被覆寫。

在 `frontend` 目錄可用以下指令重驗六項核心操作。測試伺服器由 [Playwright 設定](../../../frontend/playwright.config.ts) 啟動。

```powershell
$env:ATELIER_BROWSER_CHANNEL = 'chrome'
npm run build
npm run test:browser -- compact-studio.spec.ts simple-recipes.spec.ts simple-creation-acceptance.spec.ts settings-transfer.spec.ts prompt-converter.spec.ts studio-preview-alignment.spec.ts
```
