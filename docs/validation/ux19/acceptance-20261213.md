# UX19 其他七頁、任務抽屜與共用視窗驗收 · 2026-12-13

[Roadmap](../../planning/roadmap.md#ux19) · [變更摘要](../../history/changelog.md#ux19) · [UX15 對照](../../ui-redesign/ux15-preview-audit.md#ux19) · [新增瀏覽器案例](../../../frontend/tests/ux19.spec.ts)

Windows Chrome 使用正式前端建置、隔離 FastAPI 資料庫和模擬引擎。另用攔截回應重現未知欄位、離線及掃描不完整。畫面中的色塊是測試圖。未操作正式資料、實機 GPU 生成或真實訓練。390px 用於窄視窗回歸。各創作流程的完整尺寸、風格與主題組合留在 [UX20](../../planning/roadmap.md#ux20)。

## 逐項結果

| 項目 | 驗證內容 |
| --- | --- |
| UX19-01 [作品清單](gallery-list.png) | 固定、瀑布流與清單均核對原圖下載路徑、鍵盤聚焦、載入確認及取消後焦點。確認後核對 Checkpoint 提示詞與引擎請求數。另驗跨頁選取、燈箱換圖、來源、未存評分與筆記、批次封存、還原與匯出。見[作品選取](../../../frontend/tests/gallery-selection.spec.ts)及[作品庫](../../../frontend/tests/artwork-library.spec.ts)。 |
| UX19-02 [三張比較](comparison.png) | CFG 為 5、未知、7 時只標示第一及第三張。Steps 為 12、12、未知時不標示。原圖、完整參數與評分仍可查閱。快速比較從第二張直達相同作品。另驗 2–4 張比較、方案變因、固定條件、矩陣、JSON 交換、逐組載入與結果追溯。見[實驗](../../../frontend/tests/extended-experiments.spec.ts)與[比較驗證](../../../frontend/tests/comparison-validation.spec.ts)。 |
| UX19-03 [素材清單](asset-list.png) | 素材預設固定，切換瀑布流、清單並重載後，作品排版仍各自保留。核對搜尋、用途、封存、還原、預覽、編輯、PNG 和前處理。編輯中切換風格與主題保留輸入，轉用入口暫時隱藏。[兩種風格各六個轉用入口](../../../frontend/tests/asset-handoff.spec.ts)核對來源、缺檔和封存保護。 |
| UX19-04 模型 | [桌面矩陣](../../../frontend/tests/desktop-acceptance-matrix.spec.ts)涵蓋 1280、1440、1920 寬度的五類模型與兩種排版。核對卡片摘要、尺寸建議與技術詳情、搜尋、常用、同步、封面、版本、授權、雜湊、相容性與套用條件。 |
| UX19-05 [訓練審查](review-ready.png) | 以有資料的四階段核對修訂、已保存進度、篩選、清除和待補定位。驗證未存標註及保留圖保護、指定版本匯出、準備與啟動分離、停止及續訓、產物與歷史報告。見[審查導覽](../../../frontend/tests/training-review-navigation.spec.ts)、[訓練控制](../../../frontend/tests/training-control.spec.ts)及[原始報告](../../../frontend/tests/training-report.spec.ts)。 |
| UX19-06 系統 | 三張卡分別定位主機、引擎和容量，核對焦點與可見範圍。四分頁涵蓋記憶體、顯存、版本、位址、時間、來源、目錄、安裝與部署。未檢查時顯示待確認，完整回報可顯示正常。分類掃描不完整時保留上次可靠值。見[容量](../../../frontend/tests/storage-overview.spec.ts)與[系統快照](../../../frontend/tests/ui-style.spec.ts)。 |
| UX19-07 設定 | 五類設定與常用捷徑、外觀和作品排版同步、舊偏好載入、重設、未存路徑及連線測試分開驗證。核對[設定交換](../../../frontend/tests/settings-transfer.spec.ts)及[診斷預覽和下載](../../../frontend/tests/diagnostics.spec.ts)。 |
| UX19-08 任務與視窗 | 多張輸出僅保存第二張時，可直接開啟第二張，也能回到原任務補齊。另驗原 UUID、引擎、進度、重連、較早分頁、恢復、取消及停止確認。選模、素材、取樣、提示詞及作品視窗核對輸入、關閉與焦點。見[任務抽屜](../../../frontend/tests/task-drawer-pagination.spec.ts)、[取樣設定](../../../frontend/tests/compact-studio.spec.ts)和[提示詞助手](../../../frontend/tests/prompt-converter.spec.ts)。 |

## 驗證範圍

- 前端執行 `npm run build`、`npm run lint`、`npm run format:check`、`npm test`，均通過。
- Playwright 依受影響功能分批執行，按檔名及案例名稱去重，33 個測試檔共 227 個案例通過。包含針對修正的複驗，未執行全專案測試。
- 首次混跑時任務分頁讀到 27 筆未完成任務。獨立啟動測試服務後依原斷言驗證 25 筆、兩頁及最早一筆的原始識別碼。舊偏好案例另核對新增的素材排版預設值，系統摘要分別驗證已檢查與未檢查情境。
