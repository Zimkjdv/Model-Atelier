# UX14 八頁整合驗收 · 2026-12-12

[驗收條件](../../history/changelog.md#ux14) · [第二版功能範圍](../../ui-redesign/ACCEPTANCE.md#atelier-v2) · [Playwright 案例](../../../frontend/tests/workspace-ux14.spec.ts) · [畫面量測](matrix.json) · [送出與還原記錄](journey.json)

Windows 上的 Chrome 實際操作 Vue 正式建置。既有 322 個瀏覽器案例、1 條獨立空庫旅程與本次新增的 5 個案例，合計 **328 項**，含下述修正後重驗。八頁各檢查 12 種桌面組合。下表的結果由逐頁操作案例及畫面檢查共同支持，未將每個子流程乘以 12 重跑。

## UX14-01 功能與入口

| 核對項目 | 簡潔模式入口 | 完整模式入口 | 操作結果與案例 |
| --- | --- | --- | --- |
| 全站導覽與偏好 | 頂欄風格、創作方式、主題和左側導覽 | 同一組切換，設定頁也可選風格 | [八頁導覽與重載](../../../frontend/tests/ui-style.spec.ts)保留所選風格。創作方式、深淺主題、頁內排版分開保存，舊偏好與無法寫入時仍可操作。 |
| 簡易創作 | 創作方式 → 簡易創作 → 起始配方 | 同一配方與畫風任務 | [四個模型、16 個配方、兩項畫風任務](../../../frontend/tests/compact-studio.spec.ts)可檢查可用性，瀏覽及套用不派送。 |
| 進階流程 | 左上工作流程選單和架構選項 | 文字、重繪、修補、結構、參考五個按鈕及架構選項 | [流程矩陣](../../../frontend/tests/desktop-acceptance-matrix.spec.ts)核對 Checkpoint、FLUX、Krea 2 與輸入素材。缺元件保留阻擋和處理入口。 |
| 模型、提示詞與尺寸 | 圖文選模與預設、中文轉英文、負面提示詞、比例與自訂尺寸 | 模型能力與預設差異、正負編輯器、自訂尺寸 | [設定編輯](../../../frontend/tests/compact-studio.spec.ts)及[提示詞轉換](../../../frontend/tests/prompt-converter.spec.ts)核對套用前後差異、取消、遲到回應、輸出比例及欄位定位。 |
| LoRA、取樣與草稿 | LoRA 摘要、新增、取樣側欄、Seed、進階設定、草稿與設定交換 | 有序組合、取樣欄位、Seed、草稿與設定交換 | [跨頁旅程](journey.json)核對順序、模型與 CLIP 權重、草稿及 64 位元 Seed。[設定交換](../../../frontend/tests/settings-transfer.spec.ts)核對下載、檔案與貼上。 |
| 預檢、生成、歷史 | 生成區提示、生成圖片或 Ctrl + Enter、成圖資訊、近期生成 | 預檢提示、生成、任務與歷史資訊 | 點錯誤提示會展開並聚焦原欄位。未保存提示和[待確認請求](pending.jpg)在收合或切換後保留。[畫布](../../../frontend/tests/result-stage.spec.ts)可切換成圖、入庫、收藏、查詢與下載原圖。 |
| 作品瀏覽與整理 | 圖片、滑入或鍵盤聚焦的快捷操作、燈箱 | 清單／卡片、詳情分頁、人工評分、生成與來源 | [作品操作](../../../frontend/tests/gallery-selection.spec.ts)及[分頁與衝突](../../../frontend/tests/artwork-library.spec.ts)核對總數、符合筆數、篩選、排序、排版、補圖、原圖、收藏、筆記、評分、封存還原、批次下載與設定回填。 |
| 實驗比較 | 已選作品 → 並排比較，或比較頁 → 快速比較 | 比較方案、變因、參數矩陣、完整紀錄與報告 | [實驗操作](../../../frontend/tests/extended-experiments.spec.ts)核對各組設定、執行與結果、缺值、版本、解除關聯、還原與報告。跨頁比較仍選取同兩張作品。 |
| 參考素材 | 搜尋、上傳、點圖開啟單欄管理視窗 | 列表、雙欄管理視窗與前處理資訊 | [素材管理](../../../frontend/tests/primary-gaps.spec.ts)保留名稱、用途、檔案資訊、原圖、編輯與封存。[六種轉用](../../../frontend/tests/asset-handoff.spec.ts)保留來源，缺檔與封存不可轉用。 |
| 模型庫 | 五類分頁、卡片、星號、設定封面、編輯資料、套用到創作 | 同一分類與清單／卡片、來源授權與檔案資訊、驗證紀錄 | [分類與排版](../../../frontend/tests/desktop-acceptance-matrix.spec.ts)涵蓋 Checkpoint、LoRA、結構控制、參考及 FLUX 元件。核對搜尋、同步、相容性、SHA256、版本、授權、來源、未保存編輯與封面失效。 |
| 訓練工作區 | 四步導覽、待補項目、圖片審查與進度 | 資料包、版本、準備參數、執行紀錄、報告與產物 | [審查與匯出](../../../frontend/tests/training-review.spec.ts)核對標註未保存、來源、修訂衝突與固定資料包。[控制](../../../frontend/tests/training-control.spec.ts)與[報告](../../../frontend/tests/training-report.spec.ts)核對啟動條件、停止、續訓及產物入口。 |
| 系統資訊 | 三卡、健康摘要、需要注意與四個分頁 | 主機、引擎、分類容量、檢查安裝與各來源更新時間 | [系統讀值](../../../frontend/tests/ui-style.spec.ts)核對記憶體、顯存、版本、PyTorch、位址與容量，未知、離線、過期、未檢查分別呈現。 |
| 設定 | 常用設定與五類選單 | 引擎、目錄、外觀與語言、資料與隱私、診斷 | [連線與偏好](../../../frontend/tests/ui-redesign.spec.ts)核對測試不保存、明確套用、排版重設。切換保留位址與路徑草稿。[診斷](../../../frontend/tests/diagnostics.spec.ts)核對查詢與下載。 |
| 任務抽屜 | 頂欄任務數、縮圖、節點進度與操作 | 展開識別碼、原引擎、錯誤、歷史與恢復 | [分頁及任務操作](../../../frontend/tests/task-drawer-pagination.spec.ts)核對定位、取消與停止分別確認、失敗恢復、未知不重送、匯入和缺圖。[空清單](drawer-empty.jpg)與[讀取錯誤](drawer-error.jpg)均能用 Escape 返回原按鈕。 |

## UX14-02 畫面對照

同一個隔離資料庫與同一批圖片，在 1280×800、1440×900、1920×1080 切換簡潔／完整和深色／淺色。96 個頁面與 3 個單欄素材彈窗均無整頁水平溢出，主要區塊中心可命中，axe 的 WCAG 2 A、AA 和 2.1 AA 規則未回報違規。另驗證首屏按鈕和縮圖列、視窗內捲動、鍵盤操作及焦點返回。390px 沿用既有窄視窗回歸。自動檢查涵蓋可量測的文字對比與指定元素，無法保證所有圖片背景的對比。

以下皆為 **1440×900、簡潔、深色**。左圖取自 [UX03](../ux03/preview-20261212.md)，右圖由正式元件載入同組示例。比較畫面使用預覽內嵌圖片、模型顯示資料及受控的結果清單，與下一節的 API 旅程分開。點圖可查看原尺寸。

| 場景 | UX03 預覽 | 正式版 |
| --- | --- | --- |
| 工作台 | [![預覽工作台](../ux03/studio-1440-essential-dark.png)](../ux03/studio-1440-essential-dark.png) | [![正式工作台](studio-1440-essential-dark.jpg)](studio-1440-essential-dark.jpg) |
| 模型卡片 | [![預覽模型卡片](../ux03/models-1440-essential-dark.png)](../ux03/models-1440-essential-dark.png) | [![正式模型卡片](models-1440-essential-dark.jpg)](models-1440-essential-dark.jpg) |
| 素材管理 | [![預覽素材管理](../ux03/asset-1440-essential-dark.png)](../ux03/asset-1440-essential-dark.png) | [![正式素材管理](asset-1440-essential-dark.jpg)](asset-1440-essential-dark.jpg) |

- 工作台沿用 Animagine XL 4.0 Opt、海風與暮色、相同提示詞、16:9、28 步、CFG 5、Seed 284718635 和九張近期圖片。負面提示詞、LoRA 和取樣先收合。正式版多了架構選擇、預檢與任務入口。設定尺寸 1536×864，畫布標示載入檔案的實際像素 1672×941。
- 模型庫指定卡片排版，兩張 Checkpoint 封面並排，詳情收合。調整裁切後保留人像眼睛。正式版在封面顯示星號和設定封面，保留尺寸建議、可用狀態、編輯與套用。沒有登記的檔案大小顯示未知。
- 森林旅人採角色用途，前處理收合。正式版置中單欄，顯示名稱、用途、檔案摘要與六個入口，編輯時另開欄位。保留下載、另開原圖和封存功能。關閉後列表位置與焦點不變。

## UX14-03 連續操作與限制

1. 從模型卡片編輯版本，來回切換後取消編輯，套用 SDXL。從素材管理編輯名稱，確認切換仍保留輸入，再取消並帶入圖片重繪。
2. 保存草稿後修改名稱，核對未保存名稱、來源、正負提示詞、64×64、縮放方式、重繪幅度 0.65、兩組 LoRA 的順序與各自權重、26 步、CFG 5.5、dpmpp_2m、karras 及 Seed `18446744073709551615`。另在局部修補核對遮罩選取、未保存畫布像素與復原功能。
3. 每種風格各按一次生成。兩次 `POST /api/generate` 的 UUID 不同，其餘 18 欄完全一致。切換未造成額外生成、取消或停止。手動匯入兩筆結果並選取比較，修改過的提示詞保留到明確同意取代，還原後逐欄等於原送出前的表單，原保存草稿不變。

**範圍**　實際使用 Chrome、FastAPI、臨時 SQLite、圖片檔案和下載。引擎、硬體讀值、權重、生成及訓練狀態由[隔離平台](../../../scripts/browser_fixture.py)或測試回應提供。未連正式引擎，未跑 GPU 推論、實機訓練或觸控硬體。未執行全套後端單元測試。

**失敗與修正**　首輪兩個模型案例受同批資料影響，目標作品不在第一頁、首筆 LoRA 已不在清單。改用作品標題搜尋後按識別碼選取，元件改選可套用列。另一次建置與測試共用輸出目錄，檔案鎖定中斷建置與一個偏好案例，分開執行後通過。對照時補齊模型資料、明確選卡片排版、等待素材帶入並選定任務後才量測。修正編輯入口、封面和素材視窗後，新矩陣與受影響案例均通過。

## 重現

依[前端與瀏覽器檢查](../../development/quality-checks.md)備妥依賴後，在 `frontend` 執行。完整分批方式見同一文件。

```powershell
$env:ATELIER_BROWSER_CHANNEL = 'chrome'
npm.cmd run build
npm.cmd test
npm.cmd run lint
npm.cmd run format:check
npm.cmd run test:browser -- tests/workspace-ux14.spec.ts
```

Playwright 的各案例輸出目錄會保存全部桌面截圖、彈窗、量測和請求紀錄。版本庫保留三張對照圖、三張例外狀態、量測及跨頁資料。畫面量測的座標與大小以 CSS 像素計，`visible` 表示主要元素中心未被其他元素遮擋，`issues` 記錄 axe 違規。
