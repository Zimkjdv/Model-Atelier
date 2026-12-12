# UX17 圖片重繪與各流程專屬操作驗收 · 2026-12-13

[Roadmap](../../planning/roadmap.md#ux17) · [變更摘要](../../history/changelog.md#ux17) · [操作說明](../../models/reference-workflows.md#簡潔模式選圖與重繪) · [UX17 瀏覽器案例](../../../frontend/tests/ux17.spec.ts)

Windows Chrome 操作 Vue 正式建置，使用隔離的 FastAPI 資料與模擬引擎。截圖中的純色區塊是測試圖片。這次驗證操作、請求內容、前處理和還原，未執行實機 GPU 推論或評估成圖品質。

## 逐項結果

| 項目 | 操作與結果 | 相關案例 |
| --- | --- | --- |
| UX17-01 選圖 | 簡易創作與進階圖片流程共用縮圖選取。使用 41 張素材核對搜尋、用途、分頁、取消與焦點返回。過期回應、封存、缺圖、修訂改變均未取代原圖。可從視窗前往素材庫管理／上傳。 | [跨頁與失效素材](../../../frontend/tests/simple-recipes.spec.ts)、[素材帶入](../../../frontend/tests/asset-handoff.spec.ts) |
| UX17-02 [重繪首屏](repaint.png)與[縮放預覽](resize.png) | 模型、來源、強度與設定入口在提示詞上方。60% 對應 0.6。輸入 62.5% 後切換風格、換近期成圖，提交仍為 0.625 且原圖相同。單欄還原保留縮放，模擬 20% 至 80% 邊界時保留既有超界值並提示。64 × 64 至 1152 × 864 預覽可比較等比補白與拉伸，取消不套用。後端用 RGBA 原圖驗證白底合成與 PNG。 | [圖片工作流程](../../../backend/test_image_workflows.py)、[設定保留](../../../frontend/tests/studio-preview-alignment.spec.ts) |
| UX17-03 [局部修補](mask.png) | 可定位筆刷與合成預覽。羽化與外擴分別接受 0、64，拒絕負數、小數和 65。核對原圖比例、縮放筆刷、擦除、復原、PNG 與取消換圖後的像素，以及舊版設定和 Fooocus 固定條件。 | [畫布與遮罩](../../../frontend/tests/mask-editor.spec.ts)、[歷史版本](../../../frontend/tests/inpaint-recovery.spec.ts)、[Fooocus](../../../frontend/tests/fooocus-recovery.spec.ts) |
| UX17-04 [結構引導](control.png) | 強度 0 與 10.1 受阻，10 可用。檢查起訖及 Canny 閾值，只有明確操作才請求 CPU 預覽。Pose／Depth 顯示原圖，條件圖由引擎建立。先輸入無效 Canny 閾值再切換，兩種流程均能以 1.75 提交與恢復，請求排除 Canny 欄位。 | [三種來源與預覽](../../../frontend/tests/studio-preview-alignment.spec.ts)、[Pose／Depth](../../../frontend/tests/structure-recovery.spec.ts) |
| UX17-05 [畫風與角色](reference.png) | 相同素材切換兩個模式，權重接受 0、0.6、2，拒絕負數與超過 2 的值。核對起訖、缺元件阻擋、外觀限制提示、已登記元件及提交還原。 | [參考元件與還原](../../../frontend/tests/reference-recovery.spec.ts) |
| UX17-06 [FLUX VAE](flux.png) | Schnell 文生圖接受 1 至 4 整數步。PVC LoRA 和 VAE 圖生圖分開驗證草稿、固定配置與請求。VAE 可直接調整縮放與強度，接受 0.05、0.6，拒絕 0.049 及 1。 | [附加流程](../../../frontend/tests/flux-extensions.spec.ts)、[純文字限制](../../../backend/test_flux_workflows.py) |
| UX17-07 [Krea 2](krea.png) | 逐一核對引擎流程回報的尺寸與固定取樣。缺件時可存草稿，檢查失敗時仍阻擋生成。重新檢查成功後保留輸入，切到 FLUX 再返回仍使用 Krea 2 尺寸。核對隨機及固定 Seed。 | [固定 Seed](../../../frontend/tests/compact-studio.spec.ts)、[排隊與失敗](../../../frontend/tests/krea2-studio.spec.ts) |

## 檢查範圍

前端 `npm run build`、`npm run lint`、`npm run format:check` 和 `npm test` 通過。Playwright 分批執行 21 個檔案中的相關案例，包含 1280 × 800、1440 × 900、1920 × 1080 桌面布局及 390px 窄視窗。修正 FLUX 選圖按鈕名稱及離線測試使用的已保存任務後，依檔名與案例名稱去重共 144 項通過。未執行整套瀏覽器測試。

可在 `frontend` 目錄執行 `npm run test:browser -- ux17.spec.ts` 重驗新增案例。使用已安裝的 Chrome 時先設定 PowerShell 環境變數 `$env:ATELIER_BROWSER_CHANNEL="chrome"`。

後端 52 項通過。在專案根目錄、啟用虛擬環境後可執行以下指令。

```powershell
python -m unittest backend.test_image_workflows backend.test_control_workflows backend.test_inpaint_feather backend.test_flux_extensions backend.test_krea2_api backend.test_flux_workflows.FluxWorkflowTests.test_invalid_fields_no_network_or_ledger
```
