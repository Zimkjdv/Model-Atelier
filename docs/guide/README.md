# 圖文教學維護說明

使用者入口為 [index.html](index.html)。下載後用瀏覽器開啟即可離線閱讀；保留同目錄的 `guide.css`、`guide.js` 與 `images/`。沒有 CDN、遠端字型、npm 或伺服器需求。GitHub 的 HTML 原碼頁不是教學預覽；深入文件連結為本機 Markdown，可用編輯器閱讀。

2026-12-02 新增 Krea 2 Turbo 靜物配方的選擇、元件檢查、比例、保存和進階工作台操作，並更新兩張創作介面截圖。 [Krea 2 操作章節](index.html#krea2) · [Krea 2 工作流程](../models/krea2-workflow.md)

2026-10-30 版提供 Animagine、Pony 與 FLUX 各五份配方，以及 LoRA／單張圖片畫風簡易任務。真實成果與隔離介面示範分開標示。 [十五份配方及畫風任務驗收](../validation/simple-recipes-20261030.md) · [11.3 實測紀錄](../validation/simple-content-20261030.md)

## 本次版本與內容責任

2026-10-30 依產品基準 `40cefd9` 的正式前端重寫，同日 UX01 交付後再更新審查說明與兩張截圖。教學對應五種創作目的、模型五分類、作品選取／詳情／並排比較、訓練四階段、系統四分頁及設定五分類。功能的格式、安裝命令及完整條件仍由[文件索引](../README.md)中的主題文件維護，教學不複製另一份 API 規格。原始 `preview.html` 未變動。

教學要使用目前可見的按鈕與分頁名稱。清楚區分載入／保存／匯出／準備／開始，不把前一步當成已執行後一步。保留原請求恢復、未保存保護、專用流程相容性、平台／引擎來源區分，以及技術訓練與品質驗收的差別。

## 截圖來源

介面截圖使用正式前端與 `scripts/browser_fixture.py` 的獨立臨時資料和模擬引擎。簡易創作與進階工作台兩張截圖於 2026-12-02 以 Edge 拍攝，其餘沿用 2026-10-30 至 2026-10-31 的 Chromium 截圖。Krea 2 截圖僅操作選卡、載入與帶入進階，保留空白成圖預覽。其實機生成使用獨立紀錄。 [RTX 3060 實機紀錄](../validation/krea2-runtime-20261202.md)

| 圖片                                                  | 顯示內容與限制                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| `simple-creation.png`                                 | 1440×1360 四個模型入口，Krea 2 配方已載入，顯示比例與生成按鈕 |
| `simple-reference.png`                                | 1440×1000 圖片畫風任務，選圖／上傳／示範圖／程度；素材為真實自產圖，右側尚未生成 |
| `studio.png`                                          | 1440×900 進階工作台，顯示模型切換列與從簡易創作帶入的 Krea 2 設定 |
| `inpaint.png`                                        | 局部修補使用 64² 合成素材及未保存的中央遮罩，未送出生成 |
| `models.png`                                          | 五模型分類、當前分類同步與版型；demo 模型不代表已安裝真實權重                     |
| `asset-detail.png`                                    | 真實素材詳情介面，使用合成素材；沒有作者圖片                                      |
| `gallery.png`、`comparison.png`、`artwork-detail.png` | fixture 建立的既有合成作品；實際選取、開啟詳情及並排，未執行 GPU                  |
| `experiments.png`                                     | 當前實驗比較入口與空方案；沒有自動建立假成果                                      |
| `training-review.png`、`training-export.png`          | UX01 六張自製色塊回歸：審查通過與一張候選標註不採用的兩種已保存狀態；後者匯出停用 |
| `training-control.png`、`training-result.png`         | 新版準備／執行階段；沒有完成資料包或 run，顯示真實空狀態，未準備或開始訓練        |
| `storage.png`、`settings.png`                         | 系統摘要及設定分類；保留來源與未知容量，不將測試引擎回報當成硬體保證              |

舊 `training-report.png` 已由新版執行頁替代；無引用的舊圖不保留。截圖中可見的 `.invalid` 假引擎只用於隔離資料，使用者請依自己的 8188／選定引擎設定。

### 真實成果與參考素材

`images/examples/` 的 22 個 PNG 直接複製原始 bytes，SHA256 由 `examples/` 的 21 份 JSON 核對；沒有修圖或以示意素材充當生成成果：

- `animagine.png`、`pony.png`、`flux.png`：本輪三個原配方 v1 的真實 RTX 3060 生成，附模板快照、權重識別及環境。
- `lora-baseline.png`、`lora-style.png`：2026-10-23 原生像素 LoRA 比較的自編提示詞成果，本輪重新檢視；不是本輪新生成。
- `reference-source.png`：本輪自產 Animagine 圖的正規化素材，來源及正規化規格另存紀錄。
- `reference-zero.png`、`reference-style.png`：本輪同一 SDXL／IP-Adapter 流程、同文字／Seed／參考素材，只改權重 0 → 0.6 的真實對照。
- `animagine-*.png`、`pony-*.png`、`flux-*.png`：每模型新增四份，共十二張真實生成。各有同名 v1 JSON，記錄精確 Seed、配方、來源、環境與觀察；不改原三份模板。
- `style-lora.png`、`style-reference.png`：兩個新簡易任務各自真實生成一次，保存新模板來源；與 `lora-style.png`／`reference-style.png` 的較早對照分開，不覆寫歷史紀錄。

這些圖片沒有使用使用者或作者原圖；檢視為開發助手的有限觀察，不代表使用者畫質、作者相似度或角色身份簽核。畫風任務現可直接由簡易模式操作，JSON 實測紀錄仍不是一般設定交換封套。

教學重寫時發現的「3 / 6 已審查、0 張待補」已由 [UX01](../history/changelog.md#ux01) 修正。`training-review.png` 與 `training-export.png` 改用本次 1440×900 隔離回歸截圖：前者為 3 張候選全通過、保留／排除分列，後者為將一張候選標註設為不採用並保存後的阻擋狀態。來源皆為六張自製色塊，沒有正式資料或 GPU 工作。

## 更新及檢查

先核對正式 Vue 元件、主題文件與實際頁面，再更新文字與截圖。沿用正式 `UiIcon.vue` 的 SVG 路徑、22px 大小與筆畫，避免另畫一套相似圖示。新增圖需記錄來源及狀態，不將作者原圖、資料包或權重放入 `images/`。

以 Chromium 直接開啟本機 HTML，核對 1280×800、1440×900、1920×1080；教學本身另檢查 390px。檢查章節跳轉、所有圖片載入、沒有整頁橫向溢出、圖片放大／Escape／焦點還原、無 JavaScript 的基本閱讀、離線資源、列印展開及結束還原。axe 自動檢查僅代表所用規則結果，不等於完整讀屏或列印認證。

只改教學不需執行 GPU 生成／訓練；發現不合理流程時先在 ROADMAP 記錄實際情境、影響與驗收條件，不在截圖中掩飾問題。

## 2026-10-30 首次重寫的歷史檢查結果

四種視窗尺寸均無整頁水平溢出，14 張截圖全部載入。直接以 `file://` 在離線狀態驗證章節跳轉、目前章節提示、Enter 放大、Escape／按鈕關閉、焦點還原、無 JavaScript 導覽與原圖連結，以及列印前展開／結束還原；頁面例外、遺失資源及遠端請求皆為 0。73 個本機資源／文件／章節連結與 31 個唯一 ID 核對通過。

相同靜態檔另透過 loopback 提供給 axe，以避免 Chromium 對 `file://` 樣式表 CSSOM／XHR 的限制。四種尺寸的 WCAG 2A／2AA／2.1AA 自動違規皆為 0；`color-contrast` 仍有符號、偽元素及背景無法自動判定的 incomplete，另核對主題文字、步驟編號、程式碼與放大標籤等 11 組色彩，對比為 6.77–15.81。桌面、390px 及列印模擬另經截圖檢視；這不是完整讀屏、觸控或實體印表機認證。

本機檢查摘要在忽略的 `runtime/guide-validation.json`；UX01 的隔離重現摘要在 `runtime/guide-progress-issue.json`。本輪沒有執行產品全套回歸或 GPU 工作。

## 11.3 更新的實際檢查

本輪四尺寸離線瀏覽器案例全數通過：1280／1440／1920／390px 的 23 個本機圖片參照、三張範例與兩組畫風練習、章節跳轉、Enter 放大／Escape／焦點還原、列印前展開與結束還原，無整頁橫溢，遠端請求及頁面例外為 0。最新報告／截圖在忽略的 `runtime/quality/simple-guide-delivery-*`；創作 UI 最後截圖在 `simple-content-delivery-*`，其餘操作證據在 `simple-content-functional-*`、`simple-content-regression-*`。本輪沒有重新宣稱完整導覽讀屏、色彩對比或印表機認證；此前自動規則結果為其原版範圍。

23 項後端核對原圖 bytes／尺寸、配方版本與 SHA256、原 workflow、LoRA 及參考權重對照、模板來源及模型預設；產品瀏覽器 20 個不同案例通過。前端測試、型別／建置及格式檢查結果見[本輪驗收](../validation/simple-content-20261030.md)。

## 十五份配方與畫風簡易任務更新

本輪四尺寸離線案例通過，37 個圖片參照均能載入，十二份新增完整配方與兩個簡易畫風入口文字、原圖放大／焦點還原、列印展開及離線章節跳轉均符合測試條件，無整頁橫溢、遠端請求及頁面例外。最新導覽報告在忽略的 `runtime/quality/simple-recipes-followup-*`，簡易圖片畫風截圖在 `simple-recipes-delivery-*`，首頁選卡圖在 `simple-recipes-repair-*`；圖片／文字的來源與實際驗證範圍見[本輪紀錄](../validation/simple-recipes-20261030.md)。

2026-10-31 修正預覽畫布與操作區重疊，`simple-reference.png` 更新為本輪正式介面的 1440×1000 隔離截圖，參考素材及未生成狀態不變；來源在 `runtime/quality/simple-preview-delivery-*`。五尺寸版面及 23 項受影響操作驗證見[版面驗收](../validation/simple-preview-20261031.md)，未重跑不受影響的完整離線導覽案例。
