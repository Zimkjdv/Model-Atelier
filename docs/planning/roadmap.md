# Model Atelier — Roadmap

個人 AI 圖像創作與實驗工作台。更新日期為 2026-12-12。

**使用範圍：本專案僅供桌面電腦使用，沒有手機使用需求。** 介面驗收以桌面瀏覽器為主。390px 是既有自動化測試用的窄視窗寬度，用於檢查縮窄視窗時的溢出與操作。

這裡維護目前尚待實作、驗收及外部證據的工作。規格、操作與各次驗收條件由原主題文件保存。 [CHANGELOG](../history/changelog.md) · [原清單歷史索引](../history/changelog.md#unchecked-index)

目前共 **15 個未完成主項、20 個待驗收子項**。 [全站簡潔／完整模式 UX13–UX14](#webui-v3) · [O21 訓練計時交付](#o21) · [O20 模型載入量測交付](#o20) · [O19 任務派送交付](#o19) · [O18 簡易創作載入交付](#o18) · [O17 配方清冊交付](#o17) · [O16 訓練列表交付](#o16) · [O15 文件整理交付](#o15) · [Krea 2 與創作介面試行](#krea2-studio) · [O13–O14 交付](#audit-20261121) · [已完成變更](../history/changelog.md)

## 目前進度與接續條件

| 範圍 | 目前進度 | 下一個可驗收動作 |
| --- | --- | --- |
| [全站簡潔／完整模式](#webui-v3) | [UX12 系統資訊與設定](../history/changelog.md#ux12)已交付 | 實作 [UX13 全站任務抽屜](#ux13) |
| 簡易創作真人驗收 | 依使用者安排延後 | 有新手參與時觀察[第一次創作](#simple-first-use) |
| 模型來源 M01／M02 | 完整來源鏈仍待確認 | 取得發布者可追溯的條款適用、上游 revision 或轉檔紀錄 |
| 作者畫風／角色品質 | 角色試訓及獨立評估圖待補 | 使用已驗證資料包安排[角色 LoRA 試訓](#author-training-run)，備妥保留圖後做[固定品質比較](#author-quality) |
| 實機觸控 V01-02 | 待有桌面觸控設備 | 在實機操作遮罩筆刷並核對保存結果 |
| 官方 API A01–A07 | 尚未接入，依既定順序最後實作 | 先查 NovelAI 正式資料並確認 Mango 2 身分，才評估接入 |

技術維持 Vue／FastAPI／SQLite 與獨立 ComfyUI，保留原 UUID、端點、不可變快照、精確 seed 與未知結果的恢復規則。原始圖片、權重與 runtime 保存在 Git 外。驗收證據依配置與資料範圍記於 [docs/validation](../validation)，採用上游能力的依據見[借用決策](../research/upstream-reuse.md#reuse-assessment)。

| 範圍 | 未完成主項 | 待驗收子項 |
| --- | ---: | ---: |
| [全站簡潔／完整模式 UX13–UX14](#webui-v3) | 2 | 5 |
| P1／P6：介面、真人與實機觸控驗收 | 2 | 2 |
| P2／P4：模型來源 | 2 | 2 |
| 作者資料、試訓與品質驗收 | 2 | 3 |
| P8：官方 API（最後實作） | 7 | 8 |

<a id="webui-v3"></a>

## Web UI V3 全站簡潔／完整模式

**目標是讓八個頁面都能切換資訊密度，保留所有既有功能與資訊。** 簡潔模式以[第二版互動預覽](../ui-redesign/atelier-preview.html)為參考，適合日常創作與瀏覽，優先顯示圖片、主要操作和目前狀態。完整模式以正式版 `698e945` 為基準，適合精細調校與技術管理。兩種版面共用功能、資料、API、表單狀態、任務及驗證規則。簡潔模式收合的功能要有具名入口，不必切回完整模式才能操作。

| 選項 | 可選值 | 切換時只改變 |
| --- | --- | --- |
| 全站介面風格 | 簡潔模式（Essential）／完整模式（Advanced） | 資訊排列、預設展開程度、工具入口 |
| 創作方式 | 簡易創作／進階工作台 | 配方引導或自行調整參數的操作流程 |
| 外觀主題 | 深色／淺色 | 介面配色 |

### 六項設計建議與驗收對照

| 建議 | 驗收位置與判定重點 |
| --- | --- |
| 1. 全站風格切換 | [UX04](../history/changelog.md#ux04) 驗證風格、創作方式與主題互相獨立。日常創作先看「簡潔模式＋進階工作台」。 |
| 2. 還原三張參考畫面的操作與布局 | [UX05–UX06](../history/changelog.md#ux05) 創作工作台與畫布、[UX07](../history/changelog.md#ux07) 大圖模型卡、[UX08](../history/changelog.md#ux08) 素材管理視窗。逐一執行 UX03-02 的示範流程，再以 UX14-02 對照正式畫面。 |
| 3. 涵蓋所有頁面 | [UX05–UX13](../history/changelog.md#ux05) 涵蓋創作、模型、素材、作品、比較、訓練、系統、設定八頁及共用任務抽屜。 |
| 4. 將 11 項預覽功能正式化 | 依[功能與驗收編號](#webui-v3-features)逐項核對預覽行為及正式資料流程。 |
| 5. 採用一套全站偏好 | [UX04](../history/changelog.md#ux04) 與 [UX14](#ux14) 驗證跨頁一致、原有局部排版可用、切換不丟資料。共用同一套工作流程可避免兩套介面功能分歧。逐頁覆寫列入[條件式提案](#conditional-followups)。 |
| 6. 模式命名、預設與推出順序 | [UX03](../history/changelog.md#ux03) 先確認雙模式預覽的視覺與操作，[UX04-03](../history/changelog.md#ux04) 分別驗證首次使用、舊版升級及已選偏好。 |

正式版先串起創作、模型、素材與作品的操作流程（UX05–UX09），接著完成比較、訓練、系統、設定與任務抽屜（UX10–UX13），最後做 [UX14 整合驗收](#ux14)。每個主項下的驗收子項全數通過後才勾選主項。預覽示意與正式功能分開驗收。

**切換方案的取捨**。下表保留提案時的推薦程度，僅全站統一切換列入本期實作。

| 方案 | 優點與取捨 | 推薦程度 |
| --- | --- | --- |
| 獨立簡易版 Web UI | 設計自由度高，兩套介面需分別維護，容易出現功能落差 | ★★☆☆☆ |
| 每頁獨立切換 | 各頁彈性高，跨頁時需辨認不同模式 | ★★★☆☆ |
| 全站統一切換 | 操作一致，沿用各頁既有排版選項，無法單獨指定某頁的介面風格 | ★★★★★ |
| 全站切換加逐頁覆寫 | 可為不同頁面保留不同風格，需額外管理偏好與還原規則，列為後續選項 | ★★★★☆ |

<a id="webui-v3-features"></a>

### 11 項預覽功能與正式驗收編號

星等保留原建議的優先程度。四星與五星項目都要驗收，表內各列沿用原有子項編號。

| 功能 | 推薦程度 | 正式驗收 |
| --- | --- | --- |
| 模型範例封面、從作品庫自訂封面及缺圖替代 | ★★★★★ | [UX07-01、UX07-02](../history/changelog.md#ux07) |
| 收藏模型與篩選常用模型 | ★★★★★ | [UX07-03](../history/changelog.md#ux07) |
| 圖片式模型選擇器 | ★★★★★ | [UX05-02](../history/changelog.md#ux05)、[UX07-02](../history/changelog.md#ux07) |
| 兩種風格共用六種素材創作快捷入口 | ★★★★★ | [UX08-02、UX08-03](../history/changelog.md#ux08) |
| 成圖左右切換與快速收藏 | ★★★★★ | [UX06-01、UX06-02](../history/changelog.md#ux06) |
| 近期生成大型橫向縮圖列 | ★★★★★ | [UX06-03](../history/changelog.md#ux06) |
| 取樣參數側邊抽屜 | ★★★★★ | [UX05-03](../history/changelog.md#ux05) |
| 作品庫新增清單排版 | ★★★★☆ | [UX09-01](../history/changelog.md#ux09) |
| 快速生成快捷鍵 | ★★★★☆ | [UX05-04](../history/changelog.md#ux05) |
| 設定頁選擇作品庫預設排版 | ★★★★☆ | [UX09-01](../history/changelog.md#ux09) |
| 實驗圖片直接並排比較 | ★★★★☆ | [UX10-01](../history/changelog.md#ux10) |

### 第三階段 · 比較、訓練與管理

<a id="ux13"></a>

- [ ] **UX13 · 全站任務抽屜**
  - [ ] **UX13-01**　簡潔模式顯示可用縮圖、排隊／生成進度及主要操作，展開可查完整任務識別碼、引擎、錯誤與恢復資訊。驗證跨頁任務數、分頁、定位、結果匯入及缺圖狀態。
  - [ ] **UX13-02**　對排隊、執行中、失敗和提交結果未知的任務切換風格，確認追蹤同一任務。取消／停止仍需確認，失敗可恢復原設定，結果未知時不重複派送。

### 第四階段 · 整合驗收

<a id="ux14"></a>

- [ ] **UX14 · 八頁功能保留、視覺與操作回歸**
  - [ ] **UX14-01**　依[第二版正式驗收條件](../ui-redesign/ACCEPTANCE.md#atelier-v2)逐頁操作核對。每項原有功能與資訊均記錄簡潔、完整兩種入口及結果。錯誤、缺少必要元件、未保存與待確認狀態不可被收合隱藏，點提示能展開並定位問題欄位。
  - [ ] **UX14-02**　以同一份隔離資料在 1280×800、1440×900、1920×1080 檢查八頁 × 兩種風格 × 兩種主題，共 96 個桌面畫面，另查任務抽屜、彈窗、空資料及錯誤狀態。以相同內容、視窗尺寸及展開狀態並排比對 UX03 選定畫面與正式版，保存截圖及差異。簡潔模式首屏須符合下表，另檢查文字對比、遮擋、溢出、鍵盤操作與焦點返回，沿用既有窄視窗回歸。
  - [ ] **UX14-03**　連續操作「選模型 → 帶入素材 → 編輯 → 手動生成 → 匯入 → 比較 → 還原設定」，每步往返切換風格。逐欄核對未保存的編輯、草稿、正負提示詞、模型與架構、尺寸、遮罩、LoRA 順序與權重、取樣參數、Seed 和選取。比較兩種風格透過同一 API 送出的生成設定，確認值一致，切換本身不提交、取消或重建任務。執行[前端與瀏覽器檢查](../development/quality-checks.md)，分開記錄模擬與實機驗收範圍、失敗及未驗項目。

**UX14-01 逐頁對照**。兩欄分別核對首次呈現及操作入口。完整模式沿用正式版各頁的分頁與展開方式，常用技術資訊可直接查閱。

| 範圍 | 簡潔模式 | 完整模式 |
| --- | --- | --- |
| 創作工作台 | 左上流程下拉選單、模型縮圖與名稱、大型提示詞編輯區、負面提示詞折疊、圖形比例、LoRA 數量與新增、取樣側欄、直接編輯與隨機 Seed、大畫布與浮動工具，技術資料由資訊按鈕開啟 | 五個流程按鈕、模型與架構、完整提示詞編輯及轉換、自訂尺寸、LoRA 順序與權重、取樣及 Seed 欄位、結果資訊、縮圖與任務歷史 |
| 作品庫 | 圖片優先、滑入或聚焦顯示快捷操作、燈箱 | 檔案資訊、筆記、評分、生成來源與設定追溯 |
| 實驗比較 | 圖片並排、差異摘要、快速比較 | 比較方案、參數矩陣、完整紀錄與報告 |
| 參考素材 | 圖片瀏覽、管理彈窗、直接轉用 | 原圖、用途、檔案與前處理資料，保留六種轉用入口 |
| 模型庫 | 大圖卡片、收藏、一鍵套用，取代既有草稿前保留確認 | 清單與卡片、模型登記、同步、相容性驗證、SHA256、版本、授權與來源網址 |
| 訓練工作區 | 四步引導、圖片審查、進度摘要 | 參數、資料版本、訓練報告與產物 |
| 系統資訊 | 三張狀態卡、健康摘要、異常提醒 | 主機與引擎明細、儲存容量與分類、安裝部署及診斷 |
| 設定 | 常用設定及分類選單 | 完整設定與診斷工具 |
| 任務抽屜 | 縮圖、進度、主要操作 | 任務識別碼、引擎、歷史、錯誤及恢復 |

**UX14-02 三張參考畫面的判定方式**

| 檢查情境 | 簡潔模式首次開啟時應看到的內容 |
| --- | --- |
| 進階工作台 · SDXL 文字創作，已有近期成圖 | 左側以單一流程選單、模型縮圖、提示詞與比例為主，負面提示詞、LoRA、取樣設定先顯示摘要。右側大圖上方有資訊、收藏、下載與入庫操作，下方有橫向近期縮圖列。技術明細收進具名入口，畫布及生成按鈕不被擠出視窗。 |
| 模型庫 · 兩個有封面的 Checkpoint，卡片排版 | 兩張卡片並排，大幅封面在名稱與簡述上方，編輯、收藏、套用入口直接可見。SHA256、版本與授權欄位可從詳情開啟，首次瀏覽不展開登記表單。 |
| 素材庫 · 開啟一筆可用素材 | 居中單欄管理視窗保留背景列表。預覽、名稱、用途、檔案摘要與六種創作入口在同一視窗內，前處理詳情預設收合。高度不足時可在視窗內捲動，關閉後背景列表不跳位。 |

<a id="maintenance-20261203"></a>

## 2026-12-03 維護、模型接入與速度改善

檢視基準為 `0d39956`。相容的 SDXL checkpoint 已能透過原引擎目錄登記與選取。新增內建配方還會牽動前後端的 ID、版本與介面分組；新增模型家族則涉及元件角色、節點圖、表單和設定還原。以 Krea 2 為例，模型已可出圖後，接進簡易創作的 `6df3a1b` 仍改動 18 個檔案，含測試與文件。下列工作按這三種不同的接入成本安排。 [模型登記](../../backend/catalog.py) · [Krea 2 工作流程](../models/krea2-workflow.md)

| 實作順序 | 交付與相依關係 |
| --- | --- |
| 已交付 O15–O21 | 第二種 trainer 有明確需求時按[條件式項目](#second-trainer)接入。 |

<a id="o15"></a>

O15 已完成模型入口整理與 FLUX 選型歷史搬移，四項驗收見交付紀錄。 [O15 交付](../history/changelog.md#o15)

<a id="o16"></a>

O16 訓練列表已改為讀取摘要。100 筆合成 run 的列表中位數由 392.5 降到 284.7 ms，四類詳情檔案的開啟次數由 500 降到 0。 [O16 交付](../history/changelog.md#o16)

<a id="o17"></a>

O17 已完成版本化配方清冊及歷史相容驗收。18 份已發布配方的來源、起始參數、元件需求和 SHA256 全部相符。 [O17 交付](../history/changelog.md#o17)

<a id="o18"></a>

O18 已交付所選家族的按需檢查。首次可載入區間的 API 中位數由 11 降到 8 次，同機耗時為 147 → 153 ms。 [O18 交付](../history/changelog.md#o18)

<a id="o19"></a>

O19 已交付三個家族共用的派送模組，完成 24 組基線比對、並行與離線還原驗收。 [O19 交付](../history/changelog.md#o19)

<a id="o20"></a>

O20 已交付平台啟動、配方解析、Krea 2 與 FLUX 首張／重複／改 seed／切回量測，以及獨立 FLUX 分段與 RAM 快取保留對照。 [O20 交付、驗收與重跑方式](../history/changelog.md#o20)

<a id="o21"></a>

O21 已交付訓練分段計時及舊 run 相容報告，並以 RTX 4080 完成保存間隔對照、停止、續訓與完整性驗收。 [O21 交付與重跑方式](../history/changelog.md#o21)

<a id="audit-20261121"></a>

## 2026-11-21 整體檢視與改善順序

Vue 負責互動、FastAPI 協調任務與 SQLite 紀錄、ComfyUI 獨立推論，這個分工仍適合單人桌面工作台。接下來改善素材庫載圖及跨頁回歸。官方服務仍排在本地工作之後。

<a id="o13"></a>

O13 素材庫卡片縮圖已完成。 [O13 交付、首屏量測及原圖核對](../history/changelog.md#o13)

<a id="o14"></a>

O14 空庫到作品匯出已接入 Windows CI。 [O14 交付](../history/changelog.md#o14) · [驗收入口與報告](../development/quality-checks.md#同組隔離資料連續驗收)

<a id="krea2-studio"></a>

## Krea 2 本地文生圖與桌面創作介面

在 Model Atelier 的創作工作台新增「Krea 2 Turbo」模式，沿用獨立 ComfyUI、任務佇列與作品庫。先驗證本機出圖，再讓使用者在同一畫面看圖、改提示詞並重新生成。以 NovelAI 截圖中的設定側欄、固定生成按鈕與等比例大圖作為互動參考，沿用平台自身的文字、圖示與操作習慣。[FLUX 專用流程先例](../models/flux-workflow.md) · [NovelAI 介面案例](https://www.ptt.cc/bbs/AI_Art/M.1795662634.A.15C.html) · [K2 社群案例](https://www.ptt.cc/bbs/AI_Art/M.1782263552.A.CF6.html)

K01 已在 RTX 3060 12 GB 通過。採 Turbo FP8 scaled 與 8 步，驗證 1024 × 1024、1024 × 1280、1280 × 1024。 [K01 交付紀錄](../history/changelog.md#k01) · [量測與重跑方式](../validation/krea2-runtime-20261202.md)

K02 已完成平台任務、草稿和作品生命週期。 [K02 交付紀錄](../history/changelog.md#k02) · [Krea 2 API 契約](../models/krea2-workflow.md)

K03 已在 K2 工作台交付雙欄介面。 [K03 交付與隔離瀏覽器驗收](../history/changelog.md#k03) · [Krea 2 工作台操作](../models/krea2-workflow.md)

K04 已完成桌面試用與導覽重疊修正。 [K04 交付紀錄](../history/changelog.md#k04) · [桌面實機驗收](../validation/krea2-desktop-20261202.md)

K05 已依序完成 FLUX Schnell、SDXL 文生圖介面推廣。 [K05 交付紀錄](../history/changelog.md#k05) · [桌面實機與並排比較](../validation/text-workbenches-20261202.md)

<a id="rtx4080-followup"></a>

**RTX 4080 16 GiB 補驗已完成。** K01 三種尺寸完成出圖與資源取樣，K02–K05 通過平台生成、設定還原與桌面操作，O13 核對縮圖與原圖，O14 通過空庫到 ZIP 匯出旅程。 [補驗紀錄與範圍](../validation/rtx4080-followups-20261203.md)

**後續能力按工作流程評估。** 有畫風參考需求時，可用官方 INT8 Convrot 工作流程及專用 LoRA 單獨驗證一至兩張參考圖，再設計顯示縮圖、用途及已驗證調整項目的卡片。角色一致、保留角色換裝、多圖 Moodboard、圖生圖與 RAW 訓練各需自己的驗收案例。局部修補及結構控制沿用其畫布操作，待有對應需求再試新版面。外部提示詞工具的成果可直接貼入，Gemini 整合不列為 K2 首版依賴。[官方畫風參考流程](https://docs.comfy.org/tutorials/image/krea/krea-2#krea-2-turbo-style-reference-workflow) · [外部提示詞與本地生圖案例](https://x.com/bei351009016/status/2126241713274417425)

## P1／P6：尚未完成的介面驗收

<a id="v01"></a>

- [ ] **V01 · 桌面實機觸控補驗**
  - [ ] 驗收 V01-02：在具觸控功能的桌面設備驗證遮罩筆刷指標互動、畫布及保存 PNG。 [實機驗收方式](../validation/mask-editor-20261023.md#剩餘實機驗收) · [已交付 V01-01](../history/changelog.md#v01-01)

<a id="simple-first-use"></a>

- [ ] **簡易創作 11.1 · 真人新手首次操作**（使用者延後）
  - [ ] 觀察已完成安裝的新手能否辨識簡易入口，選卡、生成、保存及修改再生成，盡量不展開技術參數。另記錄他能否理解缺模型／元件的說明，並在處理後回到原選卡及描述。原桌面規格也將 10 秒內辨識入口列為可用性觀察目標。
  - [簡易方案驗收](simple-creation-plan.md#11-驗收清單) · [原介面驗收要求](../ui-redesign/PLAN.md#驗收要求)

## P2／P4：模型來源與授權追溯

<a id="m01"></a>

- [ ] **M01 · Pony V6 XL 完整授權條款核對**
  - [ ] 驗收 M01-01：核對固定來源修訂的完整條款與依賴，補上可追溯連結；只有模型卡標記時仍註明尚未核對全文。
  - 尚缺固定 Hugging Face 修訂與作者聲明的適用關係、作者附文及內嵌元件的確切修訂。`acceptance_complete` 與 `terms_verified` 維持 `false`。 [M01 歷次查核與證據](../history/changelog.md#m01-source-audit)

<a id="m02"></a>

- [ ] **M02 · FLUX 編碼器轉檔來源與授權鏈補驗**
  - [ ] 驗收 M02-01：取得固定 CLIP-L／T5 FP8 scaled 的可追溯原始權重 revision、轉換方式及適用條款；只有整合來源標記及 BFL 推薦上游時，`terms_verified`／`conversion_lineage_verified` 維持 false。
  - 尚缺發布者實際使用的來源修訂、轉檔腳本／參數、T5 轉換配方及逐元件條款。`acceptance_complete` 維持 `false`。 [M02 歷次查核與證據](../history/changelog.md#m02-source-audit) · [逐元件條款](../models/flux-component-licenses.md)

## 作者資料、試訓與品質驗收

以下為使用者提供的作者圖與角色目標。來源盤點以既有清單與匯入紀錄為準。 [T02 驗收](../validation/training-dataset-20261023.md) · [工作區匯入紀錄](../validation/training-workspace-20261025.md)

<a id="author-training-run"></a>

- [ ] **T03 後續 · 作者角色 LoRA 試訓**
  - [ ] 以固定 Animagine XL 4.0 Opt／SDXL UNet LoRA 完成獨立角色試訓，保存資料版本、run、設定、資源與權重指紋。依試訓目標核對側面、日常服裝與場景涵蓋，按需補圖。使用既有技術基線確認停止、恢復與租約釋放。 [已完成的畫風試訓](../history/changelog.md#t03-style-pilot-20261114) · [T02 已驗證資料包](../history/changelog.md#t02-author-review-20261114) · [訓練規格](../training/requirements.md) · [訓練操作](../training/runtime.md) · [技術驗收](../validation/hardware-resources-20261026.md)

<a id="author-quality"></a>

- [ ] **T04 後續 · 作者畫風與角色品質比較**
  - [ ] 取得未參與選型、調參或訓練的不同原作最終評估圖，保留獨立分組。現有 6 張開發評估維持原用途。
  - [ ] 回登兩件作者試訓產物並核對完整載入；各以三題材 × 兩個精確 seed × 基準／候選做 12 件比較，共 24 件。保存原圖、失敗、設定與來源，逐格人工記錄提示服從、角色一致、畫風與構圖。依既定每路徑六格中至少四格改善的訊號及其品質條件，由使用者檢視。見[固定驗收方案](../training/requirements.md#可追溯與可執行的驗收方案)及[產物操作](../training/artifacts.md)。

## P8：官方 API 服務（最後實作）

<a id="a01"></a>

- [ ] **A01 · NovelAI 官方接入查證**
  - [ ] 驗收 A01-01：核對官方 API、驗證方式、使用條件、費用與能力，以正式資料判定可接範圍。

<a id="a02"></a>

- [ ] **A02 · Mango 2 身分與官方來源查證**
  - [ ] 驗收 A02-01：確認確切模型與提供者，再核對公開權重或官方 API；網站功能不視為 API 能力。
  - [ ] 驗收 A02-02：有符合條件的公開權重時再評估本地階段，否則保留在官方服務階段。

<a id="a03"></a>

- [ ] **A03 · 正式接入門檻與服務介面**
  - [ ] 驗收 A03-01：只有確認正式接入方式才實作，分開描述本地與遠端服務能力，不顯示未支援功能為可用。

<a id="a04"></a>

- [ ] **A04 · 後端憑證保存**
  - [ ] 驗收 A04-01：驗證憑證只保存在後端，不進前端、輸出快照、日誌或版本控制。

<a id="a05"></a>

- [ ] **A05 · 提交前資料傳送及費用資訊**
  - [ ] 驗收 A05-01：明確顯示接收資料的服務及可取得的費用資訊，保留使用者提交時的選擇。

<a id="a06"></a>

- [ ] **A06 · 限流、逾時、扣費狀態與重試**
  - [ ] 驗收 A06-01：驗證未知付費結果的查詢與恢復，不自動重複付費提交，錯誤與請求可追溯。

<a id="a07"></a>

- [ ] **A07 · 遠端結果與請求設定保存**
  - [ ] 驗收 A07-01：依服務可提供範圍保存結果、設定、來源與版本，未知值不補猜，完成離線查閱驗收。

<a id="conditional-followups"></a>

## 待評估提案與條件式補驗

各列保留已記錄的觸發條件或範圍。排入主線時補上獨立驗收。

| 範圍 | 待評估或補驗 | 依據 |
| --- | --- | --- |
| 桌面人工無障礙 | 有指定桌面瀏覽器時補人工讀屏與無障礙檢查。桌面觸控設備的遮罩筆刷驗收由 V01-02 追蹤。 | [桌面介面驗收](../ui-redesign/ACCEPTANCE.md#rerun)、[V06 已驗範圍](../validation/ui-accessibility-20261023.md) |
| 顯示偏好與任務範圍 | 全站介面風格由 [UX04](../history/changelog.md#ux04) 追蹤。若有經常需要不同頁面使用不同風格的情境，再評估逐頁覆寫及恢復全站預設。跨裝置同步、英文介面、跟隨系統主題與 N05 納入訓練／安裝仍待評估。清快取需先定義資料範圍。 | [已交付 UI 範圍](../history/changelog.md#backend-backlog)、[設定規格](../ui-redesign/PLAN.md#設定) |
| N07 分類容量補驗 | 若需驗收多磁碟與 NTFS 特殊檔案，使用實際多卷、junction、壓縮／稀疏檔核對歸屬、去重和邏輯大小。既有測試以替身覆蓋跨卷與重解析點判定。 | [N07 計量](../development/storage-scan-api.md#storage-category-api)、[掃描測試](../../backend/test_storage_categories.py) |
| 簡易創作後續選項 | 依需求驗證更多比例、配方或流程組合。現有本機提示詞助手可手動預覽及套用英文，若要擴大適用範圍，另驗更多中文語意、生成品質及與繪圖同時使用的 RAM／耗時。 | [簡易方案第 10 節](simple-creation-plan.md#10-建議實作順序)、[提示詞驗收](../validation/prompt-converter-20261031.md) |
| 擴充模型的授權與依賴 | 固定 PVC LoRA、像素風 LoRA（含轉換版）、IKEA LoRA、Pose／Depth 權重、IP-Adapter／ViT-H 與 Fooocus 權重仍有來源條款或依賴缺口。需要相應使用範圍時，逐個補正式條款及固定修訂證據，按清冊記錄。 | [模型清冊](../../models)、[FLUX PVC LoRA](../models/flux-extensions.md)、[像素風 LoRA](../models/pixel-art-lora-sdxl.md)、[IP-Adapter](../models/ipadapter-reference.md) |
| FLUX 精度、量化與硬體 | RTX 4080 的固定 512²、FP8 e4m3fn／CPU 編碼器已補驗。較大尺寸、32 GiB RAM 或不同精度／卸載待指定配置。GGUF Q4 須先確認固定來源／hash／條款、量化 T5、節點與獨立流程。 | [3060 前置判斷](../models/flux-rtx3060-planning.md)、[F02 首輪](../validation/flux-runtime-20261025.md)、[4080 量測](../validation/rtx4080-followups-20261203.md#f02-flux-固定精度與卸載) |
| FLUX 流程擴充 | Redux／IP-Adapter／身份參考、多 LoRA、LoRA＋圖生圖，以及修補與結構引導目前各有未支援範圍。選定組合後再核對模型／節點，補流程、保存／還原、原請求恢復與實測。 | [FLUX 擴充界線](../models/flux-extensions.md)、[創作目的規格](../ui-redesign/PLAN.md#創作工作台) |
| SDXL 參考、結構與修補品質 | 按指定題材補 R05／L01 更多模型、seed、素材或提示格式。R02 可另驗 Pony、多圖／角色與畫風雙參考、LoRA／Canny 組合。R01 的 RTX 4080 單人 768² Pose／Depth 已驗；多人、其他尺寸與模型待有指定案例。R03 若選定新版，另驗 Fooocus refine 雙 latent、遮罩邊界品質及新配置。 | [動漫開發計畫](anime-style-development.md)、[參考品質](../validation/reference-adapter-20261023.md)、[結構參考](../features/structure-reference.md)、[Fooocus](../features/fooocus-inpainting.md) |
| 專用設定的圖片套件 | 目前的專用 JSON 使用本機素材 ID 與指紋。若要讓跨主機設定附帶原圖與遮罩，先定義檔案大小、解壓／路徑限制與逐角色 hash 驗證。 | [R07 設計](../development/specialized-workflow-formats.md#r07-專用格式設計草案) |
| 訓練額外配置 | 依實際訓練需求補多圖、長時間、其他 rank／主機等容量與資源驗收。既有 E04 證據是 RTX 4080 的 512／1024 短程幾何技術訓練。 | [T03 實測限制](../validation/training-runtime-20261025.md)、[E04 量測](../validation/hardware-resources-20261026.md) |
| <a id="second-trainer"></a>第二種訓練模型或 trainer | 有明確的新家族或訓練器時，集中各自的基底相容性、允許參數、worker 入口、產物辨識與可續訓條件。沿用資料封存、run UUID、停止與運算租約。用兩種 trainer 各跑固定合成案例，核對 prepare、啟動、產物識別與舊 SDXL run 讀回；有宣告支援續訓的組合需驗證最終步數，不相容的基底或 checkpoint 在啟動前拒絕。 | [目前固定基底](../../backend/training_runs.py)、[SDXL worker](../../scripts/training_worker.py)、[產物契約](../training/artifacts.md) |
| Docker／跨系統搬移 | 有跨 OS 搬移需求時，驗證 Windows 路徑、原圖與資料包重新綁定及還原。容器 cgroup RAM 配額換算、trainer 與跨 OS GPU 租約另行評估。 | [Docker 範圍](../operations/docker.md)、[D02 驗收](../validation/docker-deployment-20261025.md) |
| B5 · 預覽串流讀取 | 評估 Canny／羽化共用有界串流讀取，依各原契約驗證。 | [原稽核 B5](../history/codebase-audit-20261027.md#b5抽取預覽串流讀取的共用機制) |

## 歷史連結

<a id="o09"></a>
<a id="o10"></a>
<a id="o11"></a>
<a id="o12"></a>
<a id="author-dataset-review"></a>
<a id="pc02提示詞編輯區整併2026-11-07-完成"></a>
<a id="pc01中文描述轉英文提示詞2026-10-31-完成實作與隔離驗收"></a>
<a id="e02"></a>
<a id="e03"></a>
<a id="e04"></a>
<a id="ux01"></a>
<a id="ux03"></a>
<a id="ux04"></a>
<a id="ux05"></a>
<a id="ux06"></a>
<a id="ux07"></a>
<a id="ux08"></a>
<a id="ux09"></a>
<a id="ux10"></a>
<a id="ux11"></a>
<a id="ux12"></a>
<a id="ux02"></a>
<a id="f01"></a>
<a id="f02"></a>
<a id="f03"></a>
<a id="f04"></a>
<a id="backend-backlog"></a>
<a id="storage-category-api"></a>
<a id="gallery-narrow-layout"></a>
<a id="audit-20261114"></a>
<a id="o01"></a>
<a id="o02"></a>
<a id="o03"></a>
<a id="o04"></a>
<a id="o05"></a>
<a id="o06"></a>
<a id="o07"></a>
<a id="o08"></a>
<a id="已完成能力的歷史入口"></a>
<a id="2026-11-14-整體分析與優化候選"></a>
<a id="整體判斷"></a>
<a id="建議順序與完成條件"></a>
<a id="初次稽核的驗證與限制"></a>

舊章節的交付紀錄集中於 [CHANGELOG 歷史入口](../history/changelog.md#roadmap-history-index)。近期紀錄見 [O09 素材封存保護](../history/changelog.md#o09)、[O10 任務抽屜計數](../history/changelog.md#o10)、[O11 FLUX 圖片輸入](../history/changelog.md#o11)與 [O12 引擎連線回饋](../history/changelog.md#o12)。
