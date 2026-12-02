# Model Atelier — Roadmap

個人 AI 圖像創作與實驗工作台。更新日期為 2026-12-03。

**使用範圍：本專案僅供桌面電腦使用，沒有手機使用需求。** 介面驗收以桌面瀏覽器為主。390px 是既有自動化測試用的窄視窗寬度，用於檢查縮窄視窗時的溢出與操作。

這裡維護目前尚待實作、驗收及外部證據的工作。規格、操作與各次驗收條件由原主題文件保存。 [CHANGELOG](../history/changelog.md) · [原清單歷史索引](../history/changelog.md#unchecked-index)

目前共 **20 個未完成主項、42 個待驗收子項**。 [O15–O21 維護、模型接入與速度](#maintenance-20261203) · [Krea 2 與創作介面試行](#krea2-studio) · [O13–O14 交付](#audit-20261121) · [已完成變更](../history/changelog.md)

## 目前進度與接續條件

| 範圍 | 目前進度 | 下一個可驗收動作 |
| --- | --- | --- |
| 維護與模型接入 O15–O19 | 已查到模型入口文件落差、配方 ID 重複維護、訓練清單逐筆讀取詳情 | 先修[文件入口](#o15)與[訓練列表](#o16)，再依既有流程接入測試配方與驗證提交恢復 |
| 推論與訓練速度 O20–O21 | 已有固定硬體案例，仍缺同尺寸模型切換對照及穩態訓練吞吐 | 分別建立[模型冷暖載入](#o20)與[訓練分段耗時](#o21)基線，再依瓶頸試改 |
| 簡易創作真人驗收 | 依使用者安排延後 | 有新手參與時觀察[第一次創作](#simple-first-use) |
| 模型來源 M01／M02 | 完整來源鏈仍待確認 | 取得發布者可追溯的條款適用、上游 revision 或轉檔紀錄 |
| 作者畫風／角色品質 | 角色試訓及獨立評估圖待補 | 使用已驗證資料包安排[角色 LoRA 試訓](#author-training-run)，備妥保留圖後做[固定品質比較](#author-quality) |
| 實機觸控 V01-02 | 待有桌面觸控設備 | 在實機操作遮罩筆刷並核對保存結果 |
| 官方 API A01–A07 | 尚未接入，依既定順序最後實作 | 先查 NovelAI 正式資料並確認 Mango 2 身分，才評估接入 |

技術維持 Vue／FastAPI／SQLite 與獨立 ComfyUI，保留原 UUID、端點、不可變快照、精確 seed 與未知結果的恢復規則。原始圖片、權重與 runtime 保存在 Git 外。驗收證據依配置與資料範圍記於 [docs/validation](../validation)，採用上游能力的依據見[借用決策](../research/upstream-reuse.md#reuse-assessment)。

| 範圍 | 未完成主項 | 待驗收子項 |
| --- | ---: | ---: |
| P1／P6：介面、真人與實機觸控驗收 | 2 | 2 |
| P2／P4：模型來源 | 2 | 2 |
| 作者資料、試訓與品質驗收 | 2 | 3 |
| O15–O19：文件、列表、配方與提交維護 | 5 | 20 |
| O20–O21：模型載入與訓練速度 | 2 | 7 |
| P8：官方 API（最後實作） | 7 | 8 |

<a id="maintenance-20261203"></a>

## 2026-12-03 維護、模型接入與速度改善

檢視基準為 `0d39956`。相容的 SDXL checkpoint 已能透過原引擎目錄登記與選取。新增內建配方還會牽動前後端的 ID、版本與介面分組；新增模型家族則涉及元件角色、節點圖、表單和設定還原。以 Krea 2 為例，模型已可出圖後，接進簡易創作的 `6df3a1b` 仍改動 18 個檔案，含測試與文件。下列工作按這三種不同的接入成本安排。 [模型登記](../../backend/catalog.py) · [Krea 2 工作流程](../models/krea2-workflow.md)

| 實作順序 | 交付與相依關係 |
| --- | --- |
| 先做 O15、O16 | 文件導航與訓練列表可以分開交付，均可在本地驗收。 |
| 接著 O17 → O18 | 先固定配方清冊及舊快照，再調整簡易工作台。各家族仍自行驗證相容元件及參數。 |
| O19 獨立交付 | 集中任務派送前先記錄各工作流程的現行行為，逐條遷移，以原 UUID 恢復案例驗收。 |
| 有對應硬體時做 O20、O21 | 推論與訓練分開使用 GPU。先建立可重跑的基線，再依結果選擇一個變因試改。第二種 trainer 有明確需求時按[條件式項目](#second-trainer)接入。 |

<a id="o15"></a>

- [ ] **O15 · 合併重複的模型現況說明，拆開 FLUX 操作與選型歷史**
  - [ ] **O15-01　現況與入口。** 根 README 的模型用途表負責回答支援哪些模型、各做什麼。文件索引補上 Krea 2，架構頁改說明配方與模型家族如何接入。從根 README 與文件索引都能找到 Krea 2 專頁；以現行介面逐一核對 Animagine、Pony、FLUX、Krea 2 四個簡易模型入口，修正架構頁仍稱三個的敘述。 [模型用途](../../README.md#目前使用的模型) · [文件索引](../README.md) · [架構](../development/architecture.md)
  - [ ] **O15-02　FLUX 安裝頁。** 保留硬體與存取前提、固定元件、下載、續傳及完整驗檔操作。將早期來源選型及當時尚未出圖的敘述歸入既有歷史或驗收頁，保留日期與原錨點入口。讀者能分別找到「現在如何安裝」「當時為何選這組權重」「哪組硬體實際出過圖」。 [安裝頁](../models/flux-installation.md) · [歷史驗收索引](../validation/README.md)
  - [ ] **O15-03　盤點搬移影響。** 用 Git 追蹤的程式、測試、配方和文件反查擬搬移的路徑及錨點。工作流程規格、授權補查與逐日 GPU 報告保有各自來源與日期；沿用既有導向處理外部書籤。教學範例 JSON 與圖片已有前端消費者，盤點時一併核對。 [文件責任](../README.md#文件維護) · [前端資產引用](../../frontend/src/simpleExamples.ts)
  - [ ] **O15-04　驗證閱讀與下載。** 跑 `scripts/check_doc_links.py`，逐一開啟模型入口、舊 FLUX 錨點及離線教學。若更動範例或圖片位置，加跑前端正式建置與範例載入測試，核對預覽、原圖、配方下載及既有 SHA256。 [文件檢查](../development/quality-checks.md#document-links) · [範例測試](../../frontend/tests/simple-example-loading.spec.ts)

<a id="o16"></a>

- [ ] **O16 · 訓練紀錄列表只讀摘要，開啟單筆後才讀詳情**
  - [ ] **O16-01　重建基線。** 使用隔離 SQLite 和臨時 run 目錄，建立 1／25／100 筆已完成紀錄，每筆兩個 checkpoint 回執與 64 KiB 日誌。從真實 `GET /api/training/control` 各讀五次，逐次核對筆數與狀態，保存各次耗時與中位數。此次檢視的中位數依序為 5.3／96.1／466.2 ms，供同機前後對照。 [列表端點](../../backend/training_control_api.py) · [現行詳情讀取](../../backend/training_control.py)
  - [ ] **O16-02　拆開讀取路徑。** 列表直接取得 `run_id`、`status`、`resources_released`、`configuration`。保留啟動已請求、worker 仍在執行、資源已釋放及中斷等判定。用讀檔觀察或測試替身確認列表對 checkpoint 回執、資源檔、產物檔與日誌的讀取次數均為零。
  - [ ] **O16-03　核對相容性。** 用舊 run、執行中、完成、已停止、中斷及缺檔案例比對前後 JSON、列表排序與介面。無法讀取的一筆仍顯示不可用，其餘可瀏覽；選進單筆後仍可看狀態、checkpoint、原有日誌尾段及報告。 [訓練控制測試](../../backend/test_training_control.py) · [桌面工作區測試](../../frontend/tests/training-control.spec.ts)
  - [ ] **O16-04　確認改善。** 在相同主機與資料布局重跑 O16-01，記錄 1／25／100 筆的前後中位數與差值。100 筆案例應改善，並用 O16-02 的讀取次數證明省下的是列表無需的 I/O。若時間差落在重複量測的波動內，保留讀取改善的證據，繼續查詢 SQLite 與檔案開啟成本。

<a id="o17"></a>

- [ ] **O17 · 讓既有家族的新配方從版本化清冊接入**
  - [ ] **O17-01　建立共同來源。** 從現有配方 JSON 取得 ID、版本、家族、顯示分組及 manifest 引用，供後端驗證與前端型別產生或建置核對。檢查重複的 ID／版本、未知家族、遺失來源及未支援版本，錯誤能指出哪份登記有問題。 [後端配方](../../backend/template_context.py) · [前端配方](../../frontend/src/simpleCreation.ts) · [前端型別](../../frontend/src/templateContext.ts)
  - [ ] **O17-02　保存舊版身分。** 重構前列出已發布配方的來源路徑、baseline、必要元件、版本及 `recipe_sha256`，重構後逐一比對。來源路徑也參與 digest。以同一 ID 的兩個版本作測試，能精確指定舊版；錯誤版本有明確回應，不能落到最新版。
  - [ ] **O17-03　驗證新增成本。** 用測試資料在既有 checkpoint 家族加一份配方，只增配方資料、所需素材與案例，即可選卡、載入參數並保存模板來源。另用相容 SDXL checkpoint 走既有登記／選用路徑，確認一般換權重可以獨立完成。 [模型預設](../../backend/model_profiles.py) · [配方瀏覽器案例](../../frontend/tests/simple-recipes.spec.ts)
  - [ ] **O17-04　歷史相容。** 以舊草稿、終態任務、作品及無模板來源的舊資料驗證載入。相同 UUID 回傳原快照，保留精確 seed、配方版本、來源 SHA256、修改欄位及有序 LoRA；變更目前清冊後，既有作品仍能離線查看。 [模板快照測試](../../backend/test_template_context.py)

<a id="o18"></a>

- [ ] **O18 · 拆出簡易工作台各家族的配方載入與還原，縮短首次可操作時間**
  - [ ] **O18-01　集中家族差異。** 從 `SimpleCreation.vue` 抽出可用狀態、缺少元件、套用配方、帶入進階及設定還原端點的選擇。選卡、編輯、未保存提示與操作回饋留在工作台；沿用各家族現有表單與共用生成面板。用 checkpoint、FLUX、Krea 2 與單圖參考案例核對欄位與端點。 [簡易工作台](../../frontend/src/SimpleCreation.vue) · [生成面板](../../frontend/src/GenerationPanel.vue)
  - [ ] **O18-02　按選卡讀取。** 優先取得選定配方所需的引擎狀態、目錄及專用預檢，其餘卡片可延後更新。記錄各家族從選卡到可按「載入」的請求順序。模擬無關目錄回應很慢時，所選配方仍可操作；缺自身必要元件時，顯示缺項與對應操作。
  - [ ] **O18-03　切換與恢復。** 桌面測試涵蓋快速切卡、刷新中切引擎、離開後返回、引擎離線、帶未保存內容進入進階，以及提交後失聯。確認舊回應不能覆寫新選擇，原描述、素材、精確 seed 和待確認 UUID 可恢復；單純選卡或還原的生成 POST 次數為零。 [簡易創作測試](../../frontend/tests/simple-creation.spec.ts) · [Krea 2 測試](../../frontend/tests/krea2-studio.spec.ts)
  - [ ] **O18-04　量測首次操作。** 沿用正式建置、100 件合成資料、新瀏覽器 context、同機前後各 11 次。記錄首頁 JS bytes、首頁可見、第一次進簡易工作台、選定配方可載入的中位數與請求數。歷史拆包曾使首頁 JS 約 738 → 240 KB，簡易創作首次可操作 192 → 216 ms；以此次改動前版本重建對照，核對所選配方少等待哪些請求及首頁既有載入預算。 [既有基線](../validation/workspace-loading-20261114.md) · [量測腳本](../../frontend/benchmark-workspaces.mjs) · [載入回歸](../../frontend/tests/workspace-loading.spec.ts)

<a id="o19"></a>

- [ ] **O19 · 集中 checkpoint、FLUX、Krea 2 共用的任務派送與回執處理**
  - [ ] **O19-01　固定既有行為。** 從三條公開生成端點記錄成功、引擎拒絕、回執無效、傳送後失聯及取得租約失敗時的 HTTP 回應、任務狀態與實際 POST 次數。涵蓋一條需先上傳圖片的流程，保留各自錯誤資訊。 [Checkpoint 提交](../../backend/submissions.py) · [FLUX 提交](../../backend/flux_workflows.py) · [Krea 2 提交](../../backend/krea2_api.py)
  - [ ] **O19-02　逐條遷移。** 將已驗證圖的派送租約、原引擎 `/prompt`、回執解析及修訂更新集中在一個模組。家族程式仍負責圖、權重角色、即時節點檢查、素材上傳及專用錯誤映射。每遷移一條即比對 O19-01 的對應結果。
  - [ ] **O19-03　重送與競態。** 模擬兩個相同 UUID 並行、同 UUID 不同內容、預檢中切引擎、預檢後訓練取得租約，以及引擎已收件但回應中斷。檢查重複請求只造成一次派送、內容衝突回 409、無法派送時為零次；未知結果沿原引擎與 UUID 查詢，舊 revision 無法覆寫較新狀態。
  - [ ] **O19-04　端到端還原。** 由三個工作台各提交、保存作品、斷開引擎並讀回設定。比對原始 workflow、seed、元件快照及原端點；含圖片流程另核對上傳次數與輸入 SHA256。沿用取消／停止與原任務查詢的既有回歸。 [提交與恢復契約](../development/architecture.md#submission-invariants) · [空庫到匯出旅程](../development/quality-checks.md#同組隔離資料連續驗收)

<a id="o20"></a>

- [ ] **O20 · 分開量測平台套件、配方檔與模型權重的載入成本**
  - [ ] **O20-01　平台與小檔案。** 在相同平台環境以五個新 Python 程序計時 `import backend.main`（含 app／路由建立），記錄中位數及是否匯入 Torch。對 Krea 2、Animagine、單圖參考與 FLUX 配方各做五組、每組 30 次暖檔解析。此次參考值分別為 572 ms、0.23–0.44 ms／次，平台未匯入 Torch。另量正常啟動至健康端點可用的耗時，分欄呈現。若匯入或讀檔占使用者等待時間很低，記錄測量結論即可。 [平台入口](../../backend/main.py) · [配方解析](../../backend/template_context.py)
  - [ ] **O20-02　推論冷暖對照。** 固定硬體、引擎與權重版本、尺寸、步數、提示詞組合、seed、精度及卸載設定，依序比較新引擎首張、同引擎同模型下一張、切換另一模型後再切回。標記 OS 檔案快取狀態可知或未知；變更 seed 的對照用來辨識整張圖被重用。逐次保存輸出尺寸／SHA256、節點執行或快取命中證據、提交至讀回耗時及 RAM／VRAM 觀察。Krea 2 既有 4080 案例首張方圖 18.09 秒，後兩張同時改了尺寸，須補同尺寸對照。 [Krea 2 硬體紀錄](../validation/rtx4080-followups-20261203.md)
  - [ ] **O20-03　依階段選擇優化。** FLUX 固定 4080 案例的 CPU 正向／空提示編碼為 7.34／7.17 秒，載入 diffusion model 為 6.74 秒，四步取樣為 3.91 秒。沿用分段工具並區分獨立 worker 與平台引擎的快取條件，先查重複編碼及重新載入。只有觀察到可重用工作才試改，比對相同條件下各次耗時、GPU／RAM 代價、生成設定與輸出可讀性；若已命中引擎快取，記錄其範圍即可。 [分段原始數據](../validation/rtx4080-followups-20261203.json) · [FLUX 量測方式](../models/flux-runtime-observation.md)

<a id="o21"></a>

- [ ] **O21 · 建立訓練分段計時，依瓶頸驗證加速與恢復**
  - [ ] **O21-01　埋點與報告。** 分開記錄 prepare 與 worker 的環境／基底 SHA256 驗證、模型載入、latent／文字快取、首次更新、穩態更新和 checkpoint 保存。標明各段起訖與是否包含在總耗時內，另記有效步數、秒／步、峰值來源與輸出大小。未到達的階段可識別；舊 run 缺計時欄位仍可開啟。 [準備流程](../../backend/training_runs.py) · [訓練 worker](../../scripts/training_worker.py)
  - [ ] **O21-02　可比較的基線。** 使用可重建的合成資料、固定 Animagine 基底與 trainer revision，保存資料包 SHA256、圖片張數、解析度、batch、rank、seed、保存頻率與快取狀態。步數須足以觀察多個扣除首步及保存的穩態更新。既有 RTX 4080 的 512²／1024² 三步、每步存檔案例總耗時為 53.8／52.2 秒，用作技術與恢復對照。另列資料量、工作區拷貝與兩次核對約 6.94 GB 基底的成本。 [技術基線](../validation/hardware-resources-20261026.md) · [基底清冊](../../models/animagine-xl-4.0-opt.json)
  - [ ] **O21-03　一次比較一個變因。** 保存占比高，對照不同保存間隔及中斷後最多需重做的步數。前處理占比高，驗證以資料、caption、基底、編碼器、解析度與預處理配置區分的快取，逐項變更輸入應使相關快取失效。取資料造成等待時，再對照現行 `workers=0` 與候選值。按實測選其中一項，記錄前後總時間、穩態吞吐、RAM／VRAM、磁碟與限制；沒有可區分的收益時保留原設定。
  - [ ] **O21-04　停止、續訓與完整性。** 用同一合成資料驗證正常完成、要求停止、從已封存 checkpoint 建新 UUID 續訓，以及拒絕被改動的基底、資料或 checkpoint。核對最終更新步數、產物可讀與 SHA256、原 bundle 完整性、worker 結束與租約釋放。將速度結果連同適用硬體保存，作者畫風／角色品質另依 T04 驗收。 [Run 契約](../training/runtime.md) · [訓練回歸](../../backend/test_training_runs.py)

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
| 顯示偏好與任務範圍 | 視使用需求評估 N05 納入訓練／安裝、N06 全站密度與跨裝置同步。英文介面、淺色／跟隨系統是原提案後續選項。清快取需先定義資料範圍。 | [已交付 UI 範圍](../history/changelog.md#backend-backlog)、[設定規格](../ui-redesign/PLAN.md#設定) |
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
