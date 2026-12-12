# Model Atelier — Changelog

本檔保存已完成變更與當時的驗收條件；歷史測試數、未完成數及環境描述均屬該日期。現行操作見 [README](../../README.md) 與 [文件索引](../README.md)，尚未完成工作見 [ROADMAP](../planning/roadmap.md)。

<a id="ux06"></a>

## 2026-12-12 · UX06 成圖畫布與近期生成

簡潔模式可在畫布左右切換近期結果，放大、符合畫布或進入全螢幕。每張輸出都有自己的縮圖位置，點「查看全部」可定位目前任務。成圖資訊、原圖下載、匯入、收藏與開啟作品庫都對應選取的那張圖。作品庫仍可一次匯入整筆任務。

[驗收紀錄](../validation/ux06-results-20261212.md)涵蓋九筆任務、多輸出、快速切換、離線讀取、縮圖缺失、重複匯入和收藏同步。預覽不會自動入庫，也不會為填滿縮圖列下載所有原圖。

<a id="ux05"></a>

## 2026-12-12 · UX05 創作工作台的精簡設定區

進階工作台可用流程選單、圖文選模與預設比較、圖形比例和自訂尺寸、LoRA 啟用數與新增入口、取樣側欄和 Seed 快速欄位。完整模式保留五個流程按鈕。Checkpoint 與 FLUX 分別記住編輯中的流程，切換風格保留表單。生成按鈕顯示 `Ctrl + Enter`，快捷鍵共用原提交保護。

[瀏覽器驗收](../validation/ux05-studio-20261212.md)涵蓋架構限制、兩種風格的起始配方與畫風任務、選模取消、取樣與 LoRA 編輯、64 位元 Seed 和快捷鍵防重送。自訂封面與收藏由 [UX07](../planning/roadmap.md#ux07) 接續。

<a id="ux04"></a>

## 2026-12-12 · UX04 全站風格切換與偏好保存

正式版可在頂欄或「設定 → 外觀與語言」原地切換簡潔／完整模式。兩處同步顯示目前風格，創作方式與深淺主題各自保留。首次使用預設簡潔，能辨識的舊版偏好沿用完整模式，已有明確選擇時優先採用。重設顯示偏好保留創作草稿與待確認請求。

[瀏覽器驗收](../validation/ux04-preferences-20261212.md)涵蓋八種組合、跨頁、重開、舊版升級及儲存失敗。共用頁首與背景已接入[全站偏好](../development/frontend-api.md#ui-style)，各工作區的簡潔版面由 [UX05–UX13](../planning/roadmap.md#ux05) 接續。

<a id="ux03"></a>

## 2026-12-12 · UX03 離線雙模式預覽

[V3 互動預覽](../ui-redesign/atelier-preview-v3.html)保留第二版原檔，八頁與任務抽屜共用示範資料，可原地切換簡潔／完整和深色／淺色。導覽提供 11 項功能對照與操作入口。預覽只在當前分頁模擬連線、生成與保存，正式 Web UI 和引擎未變動。

[驗收紀錄與三張代表畫面](../validation/ux03/preview-20261212.md)涵蓋三種桌面尺寸的 132 個畫面，另驗證選模與成圖切換、封面與收藏套用、素材六種轉用。正式整合前仍需確認預覽的視覺與操作方式，後續進度見 [UX04](../planning/roadmap.md#ux04)。

<a id="o15-o21-review-fixes"></a>

## 2026-12-04 · O15～O21 審查修正

生成重送依 UUID 比對原請求及已凍結的配方選擇。現行清冊無法讀取時，已受理的請求仍可恢復，新任務會回報配方解析問題。前端建置檢查拒絕拼錯及型別不符的配方欄位。訓練清單遇到無效的程序身分時，該筆顯示 `unavailable`，其他 run 仍可讀取。

O20 啟動改以原生入口 `backend.main:app` 跑五次，子程序各用獨立 DATA 目錄。健康端點可用的中位數為 **743.085 ms**，範圍為 703.529–1,233.094 ms。舊報告的 1,225.274 ms 包含額外一次 app 建立，保留為當時的紀錄。生成量測從提交到 PNG 解碼完成，之後才雜湊與寫檔。引擎事件時間沿用任務量測的驗證規則。

RTX 4080 重跑 Krea 2 先跑、FLUX 先跑與非作用中 RAM 門檻 10 GiB 三組，共 24 次生成。相同請求重複提交後，**0.017–0.029 秒**取得並解碼 PNG。10 GiB 試驗切回 Krea 2 為 13.913 秒、切回 FLUX 為 10.180 秒。

O21 的 Prepare 與 worker 改用高解析度時鐘，worker 的資源取樣共用同一時間起點。沿用原封存包，以四個新 run 重測 2,768 bytes 的工作區複製，依序為 **1.954、1.251、8.057、7.991 ms**。其中一輪用正式 worker 完成 12 次有效更新，35 筆資源取樣均落在該輪 worker 的計時範圍內。 [平台、模型與訓練逐次重測](../validation/performance-timing-fixes-20261204.json)

<a id="o21"></a>

## 2026-12-04 · O21 訓練分段計時、保存間隔與續訓

**O21-01　埋點與報告。** Prepare 及 worker 各有單調時鐘，分開列環境檢查、基底 SHA256、資料驗證與複製、模型載入、latent／文字快取、首次更新、穩態更新和 checkpoint 保存。穩態秒數只累加更新區間，並依 FP16 實際完成的更新數計算秒／步。報告附磁碟 bytes、整卡取樣、程序記憶體與 Torch allocator 的各自來源。舊 run 缺計時仍可開啟，未到達與進入後中斷的階段有不同狀態。 [計時定義](../training/runtime.md#training-timing)

**O21-02　固定基線。** Windows 11 build 26300、i7-13700K、63.69 GiB RAM、RTX 4080、Torch 2.14.0+cu130。使用固定 Animagine XL 4.0 Opt 與 sd-scripts `11d8ced`。合成資料源有 3 張幾何圖，train／validation／test 各 1 張，只有 train 圖片與 caption 進入訓練。固定 512²、batch 1、rank／alpha 4、FP16、AdamW、LR 0.0001、SDPA、梯度檢查點、seed 42 和 12 步。每次用新 UUID 產生 latent／文字磁碟快取，OS 檔案快取狀態未知。

封存包共 6,501 bytes，實際複製至工作區為 2,768 bytes，四次複製落在 0–0.016 秒的計時範圍。6,938,350,040 bytes 的基底每輪驗證兩次。Prepare 的 SHA256 耗時 6.70–10.47 秒，worker 的 SHA256 另耗 5.86–9.09 秒。既有 512²／1024² 三步實測另有自己的設定與資源紀錄。 [逐次樣本與檔案指紋](../validation/training-speed-20261204.json) · [既有三步技術基線](../validation/hardware-resources-20261026.md)

上述複製秒數使用當時的 Windows 時鐘解析度。短階段重測見 [審查修正](#o15-o21-review-fixes)。

**O21-03　只改保存間隔。** 保存設定按 1、4、1、4 步交替，每組各兩次。四輪都完成 12 次有效更新，穩態各有 11 次。以下時間為兩次的中位數，記憶體列兩次的取樣範圍。

| 指標 | 每步保存 | 每 4 步保存 |
| --- | ---: | ---: |
| Prepare ＋ worker（秒） | 110.390 | 93.680 |
| Worker（秒） | 102.171 | 84.688 |
| 權重＋狀態保存（秒） | 22.938 | 6.883 |
| 穩態秒／有效步 | 1.924 | 1.929 |
| `output/` 邏輯大小（GB） | 1.960 | 0.603 |
| Worker RSS 取樣最高值（GiB） | 20.85–20.92 | 20.86–20.95 |
| 整卡 VRAM 取樣最高值（GiB） | 10.06–10.30 | 6.97–10.25 |
| Torch allocator allocated 峰值（GiB） | 5.21 | 5.21 |

兩組各有 13／4 次狀態保存，皆包含最後的完整狀態。每 4 步保存把保存時間減少約 70%、輸出磁碟量減少約 69%。四輪的 worker 時間有重疊，穩態秒／步接近。沿用現有保存頻率設定，由使用者按可接受的恢復點選擇。正常停止在步驟起點生效，若每 4 步已有一次封存，最多要重做其後 3 次已完成更新。若強制中斷剛好發生在下一個 checkpoint 封存之前，最多需重做 4 次已完成更新。比較適用於這組硬體與技術資料。

**O21-04　停止、續訓及完整性。** 沿用 12 步、每 4 步保存，在 `step-4` 封存後要求停止。原 worker 在完成第 5 步後停止並釋放租約，最後可續訓的封存點仍是第 4 步。新 UUID 從這份封存狀態完成 8 次有效更新，最終 state 到達全程第 12 步。 [停止與續訓指令](../training/runtime.md#操作)

分別改動同大小的基底副本、工作區的 caption 副本及續訓狀態副本。三次 worker 都在模型載入前拒絕，皆留下失敗階段並釋放資源。重新核對原基底、原封存包、原停止 run 的 SHA256，以及各次已封存的 checkpoint。以 CPU 讀取 38 份頂層 safetensors 的所有 tensor，皆可讀且數值有限。這次上游寫入 safetensors 的內嵌 Git 欄為 `(unknown)`，prepare 與 worker 的環境檢查均已獨立確認固定且乾淨的 trainer revision。作者畫風與角色品質仍依 T04 驗收。 [品質驗收契約](../training/artifacts.md)

**重跑方式。** 在固定 Windows 訓練環境，完成現有工作並停止受管理 ComfyUI。用同一份新合成資料包，在不同 run UUID 重跑。以下存檔順序是 1、4、1、4，每次只有保存頻率不同。封存包的 TOML 記錄絕對路徑，若在新路徑重建，可核對資料清單及 train PNG／caption 的 SHA256。 [CLI 契約](../training/runtime.md#操作) · [逐次數據](../validation/training-speed-20261204.json)

```powershell
$python = '.\.venv\Scripts\python.exe'
$fixture = 'runtime/o21-reproduction/geometry'
& $python -m scripts.training_fixture --output $fixture --resolution 512
$config = Get-Content "$fixture/config.json" -Raw | ConvertFrom-Json
$config.max_steps = 12
foreach ($interval in 1, 4, 1, 4) {
    $config.save_every_steps = $interval
    $caseConfig = Join-Path $fixture "case-$([guid]::NewGuid()).json"
    $config | ConvertTo-Json | Set-Content -LiteralPath $caseConfig -Encoding utf8
    $run = & $python -m scripts.training_run prepare --config $caseConfig | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Prepare failed' }
    & $python -m scripts.training_run run --run-id $run.run_id
    if ($LASTEXITCODE -ne 0) { throw 'Run failed' }
}
```

後端共 896 項，895 項通過、1 項跳過。Ruff、文件連結、Vue 型別與正式建置、Node 契約及 5 項 Edge 訓練控制與報告回歸通過。

<a id="o20"></a>

## 2026-12-03 · O20 平台啟動與模型冷暖載入量測

在 Windows 11 build 26300、Core i7-13700K、63.69 GiB RAM、RTX 4080 上分開量測平台 Python、隔離 ComfyUI HTTP 與獨立 FLUX worker。引擎為 ComfyUI 0.34.0（`15eb748`）、Torch 2.14.0+cu130、NVIDIA 驅動 617.42，使用 DynamicVRAM 與兩條非同步權重卸載串流。 [逐次樣本、固定 workflow 與七份權重 SHA256](../validation/model-loading-20261203.json)

本節保留當時的數字。當時的啟動樣本包含兩次 app 建立，生成的計時終點涵蓋 PNG 解碼後的雜湊與寫檔。 [修正後的重測](#o15-o21-review-fixes)

**O20-01　平台與配方。** 以 Python 3.12.10 各啟動五個新程序。直接匯入 `backend.main`（含 app 與 188 條路由）的中位數為 **557.186 ms**，五次都無 Torch 匯入。從啟動 Uvicorn 程序到 `/api/health` 可用為 **1,225.274 ms**。暖檔測試各做五組，每組 30 次，以每次平均取組間中位數。Krea 2 為 0.0029 ms、Animagine 0.0625 ms、單圖參考 0.1869 ms、FLUX 0.0909 ms。Krea 2 量到的是暖路徑的記憶體存取；沒有再拆平台匯入或配方讀取路徑。

**O20-02　首張、重複、改 seed 與切回。** 分別以 Krea 2、FLUX 作為新引擎首張。Krea 2 Turbo FP8 scaled 固定 1024 × 1024、8 步及預設編碼器裝置；FLUX.1 [schnell] 固定 512 × 512、4 步、FP8 e4m3fn 主模型及 CPU 編碼。兩邊均用 CFG 1、Euler／simple，每家族沿用同一提示詞與尺寸，換圖只變 seed。每次啟動前讀完七份權重以核對 SHA256，OS 檔案快取狀態未知。「首張」表示新引擎上的第一次生成。以下秒數從 ComfyUI `POST /prompt` 到經 `/view` 取得並解碼 PNG，包含 `/history` 輪詢。引擎事件時間另存 JSON。

| 順序與模型 | 新引擎首張 | 首次切入另一模型 | 同圖重複 | 同模型改 seed | 切回並用新 seed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Krea 2 先跑 · Krea 2 | 16.640 | — | 0.031 | 9.172 | 16.563 |
| Krea 2 先跑 · FLUX | — | 31.438 | 0.016 | 1.453 | 30.797 |
| FLUX 先跑 · FLUX | 29.078 | — | 0.016 | 1.453 | 30.078 |
| FLUX 先跑 · Krea 2 | — | 16.610 | 0.032 | 9.172 | 16.766 |

工作流程完全相同時命中 9 個節點，重用相同 PNG 和像素。只改 seed 時命中 6 個節點，取樣器重新執行且像素雜湊改變；FLUX 的兩個 `CLIPTextEncode` 都命中。預設設定下兩種順序切回模型皆命中 0 個節點。24 張輸出均核對尺寸、PNG 讀取及 SHA256，並保存節點 ID、類型、程序樹 RSS、主機 RAM 與整卡 VRAM 的取樣最高值。

**O20-03　分段與單變因試驗。** 原 F02 獨立 worker 重測總計 26.797 秒，其中正向／空提示 CPU 編碼 7.34／7.16 秒、主模型載入約 6.00 秒、四步取樣 3.69 秒。worker 先編碼並在模型階段之間明確卸載。平台使用的 HTTP 引擎在同模型改 seed 時可重用編碼，F02 的時間只能說明該獨立配置的階段成本。 [F02 隔離與測量方式](../models/flux-runtime-observation.md)

在 Krea 2 先跑的順序中，試將原生 RAM 快取對非作用中項目保留的可用 RAM 門檻由約 63.69 GiB 調為 10 GiB，作用中門檻仍約 6.37 GiB。試驗與同順序預設組的八份 workflow SHA256、尺寸與解碼像素雜湊全部相同。

| 同順序比較 | 預設 | 10 GiB 試驗 |
| --- | ---: | ---: |
| 切回 Krea 2（秒／命中節點） | 16.563／0 | 13.656／3 |
| 切回 FLUX（秒／命中節點） | 30.797／0 | 9.578／4 |
| 整輪主機 RAM 取樣最高值（GiB） | 50.27 | 56.33 |
| 整輪引擎程序樹 RSS 取樣最高值（GiB） | 29.66 | 36.56 |
| 整輪整卡 VRAM 取樣最高值（GiB） | 14.81 | 14.80 |

FLUX 切回時保留了兩段文字編碼，主模型及 VAE 仍需重新載入。Krea 2 切回時保留正向編碼、零條件及初始 latent。因試驗只覆蓋單台約 64 GiB 主機、單次順序，且主機 RAM 取樣最高值增加約 6.06 GiB，正式啟動維持預設。RAM 與整卡顯存數字包含其他程序，約每兩秒取樣，適用於本輪觀察。

從專案根目錄依序重跑。模型量測使用已安裝的固定七份權重與獨立 loopback 引擎，由工具持有運算租約。先結束手上的生成或訓練並停止受管理引擎。若 ComfyUI 根目錄存在會自動載入的 `extra_model_paths.yaml`，工具會拒絕執行，以免其他路徑的同名權重蓋過固定檔。逐次 JSON、圖與日誌存於 `runtime/o20/`，F02 存於 `runtime/flux-runtime-checks/`。 [量測工具](../../scripts/benchmark_loading.py)

```powershell
.\.venv\Scripts\python.exe -B -m scripts.benchmark_loading platform
.\.venv\Scripts\python.exe -B -m scripts.benchmark_loading models --first krea2
.\.venv\Scripts\python.exe -B -m scripts.benchmark_loading models --first flux
.\.venv\Scripts\python.exe -B -m scripts.benchmark_loading models --first krea2 --inactive-headroom-gib 10
.\.venv\Scripts\python.exe -B -m scripts.verify_flux_runtime --run
```

量測工具、FLUX 分段、Krea 2 API 及文件連結共 14 項後端測試通過。文件實際連結、變更檔案 Ruff 格式與靜態檢查也通過。

<a id="o19"></a>

## 2026-12-03 · O19 共用 ComfyUI 派送與回執

- **O19-01　基線。** 在 `020128a` 先從 checkpoint、FLUX、Krea 2 的公開生成端點記錄成功、JSON／純文字拒絕、無效回執、回應遺失、預檢後訓練占用及引擎切換，再納入三個 FLUX 圖像輸入案例，共 24 組。保存 HTTP、任務狀態、錯誤欄位、上傳和派送端點。 [基線 JSON](../validation/prompt-dispatch-20261203.json)
- **O19-02　逐條遷移。** 依序遷移 checkpoint、FLUX、Krea 2，每次比對 24 組基線。共同模組採用凍結的圖與原引擎，統一處理租約、`/prompt`、解析回執及 revision 更新。各家族繼續處理預檢、素材上傳及錯誤映射。數字型 `prompt_id` 統一保存為 `unknown`，由原任務查回。 [共用派送](../../backend/prompt_dispatch.py) · [驗證案例](../../backend/test_submission_dispatch.py)
- **O19-03　並行與恢復。** 各家族同 UUID 並行僅派送一次，內容衝突回 409。預檢期間切引擎或訓練取得租約時皆為零次派送。派送中插入較新 revision，晚到回執保留較新的狀態。模擬引擎已收件但回應遺失後切換設定，再以原引擎查回完成狀態。
- **O19-04　作品與輸入。** 以隔離 FastAPI／SQLite 與合成引擎完成三種文生圖及 FLUX 圖生圖，保存作品後關閉引擎。以 GET 查回原 workflow、最大 64 位元 seed、元件快照及原端點，查閱期間的引擎請求為零。圖生圖只上傳一次，保存的輸入 PNG SHA256 與實際上傳內容相符。

全量後端 890 項通過、1 項跳過，包含取消、停止與查回原任務。25 項 Edge 工作台測試及 1 項空庫到 ZIP 匯出的隔離旅程通過。 [既有連續旅程](../development/quality-checks.md#同組隔離資料連續驗收)

<a id="o18"></a>

## 2026-12-03 · O18 簡易創作按所選家族讀取

配方可用狀態、缺件、套用、進階表單和設定還原端點集中在家族模組。工作台處理選卡、編輯、未保存保護與回饋。選卡後只讀目前家族所需資料；晚到的舊回應由讀取 scope 拒絕，發佈前核對目前引擎網址。 [前端通訊契約](../development/frontend-api.md) · [家族模組](../../frontend/src/simpleRecipeFamilies.ts)

以 Edge 158、1440 × 900、100 件合成資料比較 `64c5de9` 與本次版本，每版各 11 次新瀏覽器 context。從首頁進入模型庫再到簡易工作台，等待已登記的 Animagine 配方可按「載入」。 [逐次量測](../validation/simple-recipe-loading-20261203.json)

| 指標（中位數） | 改前 | 改後 |
| --- | ---: | ---: |
| 首頁可見 ms | 127 | 117 |
| 首頁解碼後 JS bytes | 243,908 | 243,908 |
| 進簡易工作台到可載入 ms | 147 | 153 |
| 同區間完成的 API 請求 | 11 | 8 |

首次選中 checkpoint 時不讀 FLUX、LoRA 和參考元件目錄。共用的引擎狀態、任務、模型和取樣資料照常讀取。本機中位數未縮短。以延遲 FLUX 目錄的瀏覽器測試確認可立即切到 Krea 2 並等自己的 readiness，之後進單圖參考只補查 checkpoint、取樣與參考元件；選卡與載入合計零生成 POST。正式建置及 32 項 Edge 回歸通過，涵蓋引擎切換、離頁返回、離線、未保存轉交和原 UUID 恢復。 [瀏覽器案例](../../frontend/tests/simple-creation.spec.ts)

重跑時在各版本的 `frontend` 完成正式建置，使用同一[量測腳本](../../frontend/benchmark-workspaces.mjs)執行 `node benchmark-workspaces.mjs before --recipe` 與 `node benchmark-workspaces.mjs after --recipe`。完整原始報告存於 `runtime/quality/o18-before.json` 與 `o18-after.json`。

<a id="o17"></a>

## 2026-12-03 · O17 內建配方採用版本化清冊

- **O17-01　共同資料。** 後端從共同索引查驗 ID、版本、家族、分組與必要 manifest，Vite 於建置時以同一份 JSON 產出簡易配方資料。以缺檔、重複 ID／版本、未知家族、無效分組及未支援版本的合成清冊核對錯誤會指出來源檔。 [配方接入方式](../development/architecture.md#模型與配方接入)
- **O17-02　版本與指紋。** 與 `5152663` 比對 18 份已發布配方的來源路徑、版本、起始參數、元件需求及 SHA256，全部相符。在隔離清冊追加同 ID 的 v2，簡易模式顯示 v2，API 仍可精確指定 v1。不存在的 v3 回 422；已用 UUID 改版本回 409。v1 範例仍與原版本配對。 [發布配方指紋](../validation/simple-recipe-registry-20261203.json)
- **O17-03　僅用資料新增一份配方。** 隔離正式建置只增加測試配方 JSON，沿用現有 SDXL 權重，實際在桌面選卡、載入、用最大 64 位元 seed 生成合成結果並存入作品庫。來源與版本隨任務凍結。另驗證一般 SDXL checkpoint 可經模型庫登記和選取並走標準提交。這些案例使用合成引擎。 [配方回歸](../../backend/test_template_context.py)
- **O17-04　歷史相容。** 切換清冊後核對舊草稿、已完成任務、原作品與無模板來源的標準提交。原 UUID 離線查回同一份快照，保留原版 SHA256、修改欄位與精確 seed，有序 LoRA 由既有任務、作品、草稿與恢復回歸核對。 [既有 LoRA 回歸](../../backend/test_multi_loras.py)

後端全量第二輪共 886 項，885 通過、1 跳過。第一輪有一項 Windows 程序終止後的運算租約釋放檢查失敗，等前端檢查結束後重跑全量後端通過。前端正式建置、Node 契約、26 項 Edge Chromium 回歸與文件連結檢查通過。

<a id="o16"></a>

## 2026-12-03 · O16 訓練列表讀取摘要

`GET /api/training/control` 直接讀取 run 摘要，與單筆詳情共用 manifest、原狀態、啟動標記、程序與運算租約的判定。Checkpoint 回執、資源、產物及 log 尾段由單筆詳情與報告讀取。列表回應、排序與 SQLite 資料格式沿用既有契約。 [訓練工作區](../training/workspace.md) · [摘要與詳情實作](../../backend/training_control.py)

在 Windows 11 build 26300、Intel Core i7-13700K、Python 3.12.10 比較 `6bff142` 與本次變更。用隔離 SQLite 與臨時 run 建立 1／25／100 筆完成紀錄，每筆含兩個 checkpoint 回執、資源檔、產物檔及 64 KiB 日誌。透過 TestClient 對實際 ASGI 端點各量五次，另以一次請求計數四類詳情檔案開啟次數。三組前後的列表回應 SHA256 皆相同。 [逐次量測及回應 SHA256](../validation/training-list-20261203.json)

| run 筆數 | 原中位數 ms | 新中位數 ms | 減少 ms | 一次列表開啟詳情檔案 |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 5.408 | 4.569 | 0.839 | 5 → 0 |
| 25 | 98.854 | 72.079 | 26.775 | 125 → 0 |
| 100 | 392.482 | 284.675 | 107.807（27.47%） | 500 → 0 |

重跑時先將量測腳本複製到基線 checkout 的 `scripts/`，再從各自的專案根目錄依序執行。基線輸出用 `o16-before.json`，新版用下方路徑。每組均計入第一筆請求，結果適用於這組本機合成資料與讀取路徑。 [量測程式](../../scripts/benchmark_training_control.py)

```powershell
.\.venv\Scripts\python.exe -m scripts.benchmark_training_control --output runtime/quality/o16-after.json
```

訓練相關的 82 項後端測試、5 項 Edge Chromium 工作區及報告測試、Vue 型別與正式建置通過。回歸涵蓋已登記的舊 run、啟動中、啟動結果不明、執行中、完成、停止、中斷及缺檔，核對列表排序、摘要與詳情狀態、完整 checkpoint 與最後 64 KiB 日誌。瀏覽器可從缺檔項目切換至可讀 run 並查看詳情。 [後端測試](../../backend/test_training_control.py) · [桌面回歸](../../frontend/tests/training-control.spec.ts)

<a id="o15"></a>

## 2026-12-03 · O15 整理模型文件入口與 FLUX 安裝指南

- **O15-01　模型入口。** 根 README 的模型用途表與文件索引均可前往 Krea 2 專頁。架構頁說明 checkpoint 登記、內建配方及專用模型家族的接入方式。正式建置的簡易工作台顯示 Animagine XL 4.0 Opt、Pony Diffusion V6 XL、FLUX.1 [schnell] 與 Krea 2 Turbo 四個入口，離線教學可跳轉到 Krea 2 操作章節。 [模型用途](../../README.md#目前使用的模型) · [文件索引](../README.md#模型與-flux) · [架構說明](../development/architecture.md#模型與配方接入)
- **O15-02　FLUX 現行操作與來源。** 安裝頁集中硬體及存取條件、唯讀預檢、下載／續傳和離線驗檔。2026-10-04 的選型與磁碟快照移入 2026-10-05 整合紀錄。F01 安裝、RTX 3060 原生／平台出圖及 RTX 4080 固定案例各有實測入口。 [安裝與驗檔](../models/flux-installation.md) · [早期選型](../validation/flux-integration.md#source-selection) · [GPU 實測索引](../models/flux-installation.md#目前實測與下一步)
- **O15-03　引用盤點。** 確認原 FLUX 安裝頁七個錨點均可解析，其中 `#source-selection` 與原中文標題指向歷史入口。前端範例與 Docker 都直接引用教學資產，核對 Git 追蹤的 59 個教學圖片與配方檔案。 [舊錨點](../models/flux-installation.md#source-selection) · [前端引用](../../frontend/src/simpleExamples.ts) · [Docker 建置](../../deploy/docker/Dockerfile)
- **O15-04　回歸。** 文件連結檢查、文件與範例共 6 項後端測試、Vue 型別與正式建置通過。19 項 Edge Chromium 案例通過，含四種視窗寬度的離線教學、範例預覽、原圖與配方 bytes，以及簡易創作四個模型入口的相關操作。 [離線教學](../guide/index.html) · [品質入口](../development/quality-checks.md#document-links) · [範例載入測試](../../frontend/tests/simple-example-loading.spec.ts)

<a id="rtx4080-followup-20261203"></a>

## 2026-12-03 · RTX 4080 桌面補驗

在實體 RTX 4080 完成 K01–K05、O13 與 O14 的補驗。K01 三種尺寸均出圖並核對 SHA256；K02 通過最大 64 位元 seed、原請求重查與離線還原；K03–K05 通過桌面操作、作品設定回填及 FLUX／SDXL 並排比較。O13 卡片回應量降 98.868%，O14 原空庫到 ZIP 匯出旅程通過。

另以同一輸入完成 R01 單人 768² Pose／Depth 的生成、條件圖及離線還原，並以固定四元件完成 F02 的 512² 精度與卸載量測。多人、其他精度／卸載、較大尺寸與 32 GiB RAM 按各項條件追蹤。 [硬體、結果與範圍](../validation/rtx4080-followups-20261203.md) · [機器可讀證據](../validation/rtx4080-followups-20261203.json)

<a id="o14"></a>

## 2026-12-02 · O14 將空庫到匯出的完整旅程納入 CI

一般 46 份 spec 維持原 8 批，每份分派一次。品質入口在一般批次後用下一個獨立埠啟動全新空庫，執行原 Playwright 旅程一次。調整設定組合以只建立一個空庫 fixture。Windows CI 全工作預算 50 分鐘。旅程的輸出和 HTML 報告位於各自的 `journey-results`、`journey-report`，由 CI 工件保存。

本機驗證空庫到 ZIP 匯出、原圖指紋、素材與作品還原、失敗狀態及精確 seed。品質入口測試驗證各批與旅程各用不同埠和報告目錄，並核對旅程失敗回傳非零。 [品質入口與預算](../development/quality-checks.md#同組隔離資料連續驗收) · [Windows CI](../../.github/workflows/quality.yml)

<a id="o13"></a>

## 2026-12-02 · O13 降低素材庫卡片圖片傳輸量

素材卡片採長邊至多 384px 的延遲載入 PNG 縮圖，維持透明度及比例。從正規化 PNG 即時產生，舊素材也可直接使用。縮圖請求失敗時保留可開啟的卡片。詳情、原圖及創作仍讀取素材正規化 PNG。

同一組 12 張 3072 × 2048 素材、1440 × 900 的 Edge Chromium、兩次新瀏覽器工作階段。改前與改後均發出 12 張相同素材的圖片請求，回應內容從 **181,614,874 bytes 降到 1,847,968 bytes（−98.98%）**。模擬單張縮圖回傳 404，卡片仍能開啟詳情並讀取相同 SHA256 的原尺寸圖片。用圖生圖的原素材讀取器核對全組 12 張的位元組長度和 SHA256。比對與截圖保存在 `runtime/o13-benchmark-1796164722876/`。

<a id="k05"></a>

## 2026-12-02 · K05 將創作操作推廣至 FLUX 與 SDXL 文生圖

兩種模型加入欄底任務狀態、持續顯示最近成圖、成圖實際尺寸與精確 seed，以及直接沿用設定、匯入的操作。先在 FLUX Schnell 完成四元件草稿及作品還原，再驗 SDXL 的 checkpoint、負面提示詞和有序 LoRA。兩組在 RTX 3060 各完成三張生成，並在作品庫並排比較同題材輸出。 [桌面驗收](../validation/text-workbenches-20261202.md)

<a id="k04"></a>

## 2026-12-02 · K04 完成 Krea 2 桌面創作試用

在 RTX 3060 與 1440px 桌面瀏覽器完成直幅出圖及匯入，固定 seed 改一句提示詞再生成，切成橫幅後從作品庫還原第一張。修正既有流程導覽覆蓋提示詞的問題，並用原輸出在 1440px、1280px 重驗位置及作品還原。 [操作、量測與截圖位置](../validation/krea2-desktop-20261202.md)

<a id="k03"></a>

## 2026-12-02 · K03 試行 Krea 2 桌面雙欄工作台

在進階工作台的「模型架構」加入 Krea 2 Turbo。左側設定獨立捲動，欄底固定生成與任務狀態。右側以原比例顯示成圖，下一張等待或失敗時保留上一張。尺寸、seed、沿用設定及匯入作品均跟隨當前成圖。支援草稿、原請求恢復、任務抽屜定位與作品庫回填。 [Krea 2 操作](../models/krea2-workflow.md)

隔離瀏覽器驗證 1440px 生成操作可見、設定區捲動時按鈕位置維持、可用鍵盤送出，以及新任務排隊、失敗時成圖和原 seed 保留。390px 縮窄視窗核對無橫向溢出。 [介面回歸案例](../../frontend/tests/krea2-studio.spec.ts)

<a id="k02"></a>

## 2026-12-02 · K02 接入 Krea 2 平台生成與作品還原

FastAPI 接入有版本的 Turbo 文生圖，沿用共用任務 UUID、進度與作品匯入。Krea 2 草稿保存支援 revision，生成預檢即時核對三個元件與九個原生節點。 [Krea 2 API](../models/krea2-workflow.md)

RTX 3060 實測在隔離資料庫保存草稿，以 `18446744073709551615` 為 seed 出一張 1024 × 1024。完成後匯入作品，禁止驗收程式連線引擎再載入原圖、還原任務與作品設定，核對提示詞、seed、尺寸、採樣及元件快照。原請求 UUID 重查仍只有一個任務，證據位於 `runtime/k02-live-s44_ukfv/`。隔離測試涵蓋缺模型、缺節點、引擎離線、提交回應遺失、UUID 衝突及草稿修訂衝突。 [API 回歸測試](../../backend/test_krea2_api.py)

<a id="k01"></a>

## 2026-12-02 · K01 建立 Krea 2 Turbo 本機出圖基線

固定 Comfy-Org 的三個權重與官方模板修訂，逐一比對本機檔案 SHA256，並核對即時引擎的九個原生節點。RTX 3060 12 GB 在 8 步、CFG 1、DynamicVRAM 與 CPU 卸載下完成方幅、直幅和橫幅。三次分別耗時 51.640、55.188、55.391 秒。 [量測、檔案指紋與重跑方式](../validation/krea2-runtime-20261202.md)

<a id="o12"></a>

## 2026-11-21 · O12 區分引擎連線測試與保存

設定頁依操作顯示「測試中…」或「保存中…」。測試的等待、成功及失敗訊息都標明受測位址。保存完成時顯示實際套用的位址。等待回應時鎖定位址欄位與兩個操作按鈕，表單也會拒絕重複提交。 [引擎連線操作](../operations/setup-and-operations.md#第一次使用與恢復)

16 項相關後端測試、前端建置與契約檢查、5 項 Edge Chromium 隔離案例通過。延遲回應時模擬再次點擊與提交，測試期間記錄兩次明確測試及零次設定寫入，保存期間僅記錄一次 PUT。保存後核對 SQLite 所回報的正規化位址，另驗證 1440px／390px 的保存失敗回饋。 [設定頁回歸案例](../../frontend/tests/ui-redesign.spec.ts)

<a id="o11"></a>

## 2026-11-21 · O11 說明 FLUX 圖片輸入的支援範圍

素材庫的流程說明與能力 API 列出 `flux1-schnell-image2image-v1`，標示一張未封存素材、固定 Schnell 主模型／CLIP-L／T5／VAE 與 512×512／4 步／FP8／CPU 編碼器。素材庫可直接開啟 VAE 構圖重繪。FLUX 的 Redux、IP-Adapter、畫風與角色參考仍待整合。素材庫與參考流程文件指向同一份配置與操作。 [參考流程](../models/reference-workflows.md#flux-vae-圖生圖) · [固定配置與操作](../models/flux-extensions.md#從介面操作)

30 項相關後端測試、前端建置與 5 項 Edge Chromium 隔離案例通過。桌面驗證 API 與素材庫顯示的流程 ID、單張輸入、固定配置連結，以及從 LoRA 切回素材庫後再次開啟 VAE 模式。全程未增加生成任務。瀏覽器案例結束後手動停止隔離服務，Playwright 以 0 結束。 [桌面回歸案例](../../frontend/tests/secondary-gaps.spec.ts)

<a id="o10"></a>

## 2026-11-21 · O10 降低任務抽屜收起時的查詢成本

抽屜收起時只查未完成筆數，展開時讀取當頁摘要。切換抽屜狀態會取消前一次查詢，瀏覽器分頁隱藏時暫停輪詢並釋放進度連線。重新開啟會載入原頁並保留原任務定位，每頁最多監聽四筆。 [任務抽屜契約](../development/list-pagination.md#task-drawer-pagination)

同一台 Windows 主機使用原合成資料產生器。每種規模在同一座臨時 SQLite 庫內交錯量測原概覽首頁及新計數端點，每個端點先暖身一次，再量七次 TestClient 請求。兩組任務均為已完成。 [合成資料](../../scripts/listing_dataset.py)

| 任務數 | 概覽／計數中位耗時（ms） | 概覽／計數回應大小（bytes） |
| ---: | ---: | ---: |
| 100 | 10.6／8.4 | 3,582／18 |
| 2,000 | 120.5／43.4 | 3,582／18 |

原始樣本位於 `runtime/quality/o10-task-drawer-benchmark.json`。計數仍需讀取符合範圍的任務狀態，耗時會隨資料成長。

33 項後端測試、前端型別與正式建置、靜態檢查、前端契約與 4 項 Edge Chromium 隔離案例通過。瀏覽器涵蓋計數更新、前景／背景切換、取消待回應的計數、保留頁碼、原 UUID 定位及四條連線上限。案例結束後手動關閉本次隔離測試服務，Playwright 以 0 結束。報告位於 `runtime/quality/o10-browser-verified-report`。 [抽屜回歸案例](../../frontend/tests/task-drawer-pagination.spec.ts)

<a id="o09"></a>

## 2026-11-21 · O09 FLUX 圖生圖草稿的素材封存保護

素材引用查詢會將 `flux_extension_draft:` 的圖生圖草稿 ID 列在 `drafts`。仍被草稿使用的素材封存時回傳 HTTP 409，改名與用途編輯照常可用。草稿改用另一張圖並保存後，引用保護移到新圖。既有草稿會直接套用此規則。 [素材引用契約](../models/reference-workflows.md) · [引用查詢](../../backend/assets.py)

在臨時 SQLite 庫驗證新建與既有草稿、改名、換圖、封存及封存後拒絕重新綁定。並行送出保存與封存請求時，只有先完成寫入的一方成功，另一方回傳 409。 [回歸案例](../../backend/test_flux_extensions.py)

26 項相關後端回歸與文件連結檢查通過。後端全套執行 875 項，其中 1 項跳過。Windows 啟動器測試在字碼頁 950 與 65001 均回報找不到 PowerShell，單獨執行也重現。 [啟動器回歸測試](../../backend/test_startup_scripts.py)

<a id="audit-20261121"></a>

## 2026-11-21 · 整體檢視與 ROADMAP 歸檔

核對本機生成與訓練的責任邊界、草稿與素材的 SQLite 紀錄、任務概覽、桌面素材庫與設定頁、功能文件和 Windows CI。原有 13 個待辦主項繼續追蹤，新增 O09–O14 六項改善及各自的驗收條件。作者資料的現存 run 紀錄證實，`v3-t02-trial` 的 8 張圖畫風試訓已完成。角色試訓與兩條路徑的品質比較仍列在 ROADMAP。 [改善清單](../planning/roadmap.md#audit-20261121) · [訓練交付紀錄](#t03-style-pilot-20261114)

- 用臨時 SQLite 與合成素材確認 FLUX 草稿的引用漏列。另以既有清單資料產生器建立 100 與 2,000 筆終態任務，對概覽第一頁各暖身一次，再取七次本機 TestClient 請求中位數。 [O09 修正紀錄](#o09) · [O10 修正及量測](#o10)
- 15 項相關後端測試、前端 Node 契約、Vue 型別與正式建置通過。Edge Chromium 三項隔離案例通過，涵蓋 Pony 配方帶入進階表單的取消及確認，以及設定、素材兩頁在 1440px／390px 的鍵盤、無障礙與整頁寬度。三案結束後手動關閉該次隔離測試服務，Playwright 隨後輸出報告並以 0 結束。報告位於 `runtime/quality/roadmap-20261121-browser-report`。
- 另在 1440px 延遲連線測試的模擬回應，觀察到保存按鈕顯示「保存中…」。瀏覽器送出 `POST /api/engine/test`，寫入設定的 PUT 請求為零。文件檢查通過 117 份 Markdown／HTML 的 1,306 條本地連結。本次抽查未執行全套 CI、GPU 生成／訓練、真人或實體觸控驗收。 [O12 修正紀錄](#o12)

<a id="roadmap-history-index"></a>

### 從 ROADMAP 移入的歷史入口

| 已交付範圍 | 原紀錄 |
| --- | --- |
| 作者候選審查、畫風與角色資料包、首次畫風試訓 | [T02 審查與資料包](#t02-author-review-20261114) · [T03 畫風試訓](#t03-style-pilot-20261114) |
| 作品庫窄視窗與 O01–O08 | [稽核與交付索引](#audit-20261114) |
| 硬體 E02–E04、介面 UX01／UX02、FLUX F01–F04 | [分項完成說明](#roadmap-archive-20261114) |
| 任務抽屜 N05、顯示偏好 N06、分類容量 N07 | [UI 交付](#backend-backlog) · [現行掃描 API](../development/storage-scan-api.md#storage-category-api) |
| 本機提示詞助手 | [PC01 中文轉英文](#pc01) · [PC02 提示詞編輯](#pc02) |

## 2026-11-17 · 桌面操作與 Windows 瀏覽器回歸

- `82aee8c` 補上側欄首頁連結的可讀名稱、模型分類標題及生成阻擋欄位的群組語意，移除三個專用工作台的重複提示詞標籤，並修正設定、比較、模型及素材在窄桌面視窗的換行。Playwright 案例配合實際入口與展開操作，Windows 品質工作的時限從 20 分鐘調為 45 分鐘。 [桌面樣式](../../frontend/src/redesign.css) · [無障礙案例](../../frontend/tests/ui-accessibility.spec.ts) · [CI 設定](../../.github/workflows/quality.yml)
- `2355eb2` 修正 Pony 配方轉交的測試時序。同一個對話框監聽器依序取消、接受，各自等到對話框關閉，再核對進階表單保留舊內容或套用新內容。 [簡易創作回歸案例](../../frontend/tests/simple-creation.spec.ts)

<a id="t03-style-pilot-20261114"></a>

## 2026-11-14 · T03 首次作者畫風試訓

使用 T02 的 `v3-t02-trial` 畫風資料包（8 張訓練圖）、固定 Animagine XL 4.0 Opt 基底及 RTX 3060 完成 32 步 SDXL UNet LoRA 試訓。解析度 512、rank 4、learning rate 0.0001、seed 42。第 16 與 32 步有完整封存狀態。最終權重 21,587,220 bytes，SHA256 `e246cbf42c88eaee281e07ff906b4c967ee87d41903cc61d21fb9d995daf0305`，已核對權重、最終訓練狀態與運算租約釋放。訓練程序的 PyTorch 峰值配置為 5.19 GiB。

Run `d660aa8c-5c71-45e2-b727-1098b73db715` 保存在 Git 忽略的 `runtime/training/runs/`。本次驗證短程訓練與產物完整性。角色試訓、模型庫回登及品質比較另有驗收條件。 [T03 剩餘工作](../planning/roadmap.md#author-training-run)

<a id="t02-author-review-20261114"></a>

## 2026-11-14 · T02 作者圖候選審查與試訓資料包

沿用 R02 的 22 張原圖與凍結清單，逐圖核對 SHA256、大小、尺寸與解碼，並為原 10 張候選補全單行內容 caption 及獨立畫風觀察。角色路徑以既有參考圖比對，保留 5 張外觀符合的候選，排除 4 張外觀不同及 1 張身分不確定的圖片。兩份新修訂保留原本 6 張開發評估及既有分組和曝光。清單、逐圖判讀和檢查回執位於 Git 忽略的 `runtime/t02-author-review-20261114/`。 [原始 T02 驗收](../validation/training-dataset-20261023.md)

使用者指定隨機挑選，以固定種子 `20261114` 從已審查候選抽出畫風 8 張及角色 4 張。`v3-t02-trial` 記錄使用者指示與本機 LoRA 試訓用途。原始發布網址仍未核實。兩份資料包都通過清單與檔案雜湊、PNG／caption、TOML、來源群組及 train-only 核對，隔離平台的實際匯入和匯出也通過。42 項相關回歸通過，29 個原始輸入檔案的位元組不變。

封存結果位於 Git 忽略的 `runtime/t02-author-review-20261114/trial-v3/`，內有 `style-bundle`、`character-bundle` 與抽樣／驗證摘要 `summary.json`。各清單保留 6 張開發評估，未曝光的最終評估圖仍為 0 張。尚未開始訓練。 [T03 試訓](../planning/roadmap.md#author-training-run) · [T04 品質比較](../planning/roadmap.md#author-quality)

<a id="o08"></a>

## 2026-11-14 · O08 簡易創作範例圖按需載入

三張起始配方卡改用從原始 PNG 產生的 328 × 328 WebP。詳細範例及畫風對照展開時才讀取對應原圖，切換配方會收合。圖片載入預留比例，失敗時顯示提示並保留原圖連結。原始 PNG、配方 JSON、來源雜湊及精確 Seed 已核對。

三次桌面 Chromium 冷啟動量測，首訪圖片維持三個請求，內容由 3,089,888 降至 56,008 bytes，減少 98.2%。收合時切換配方沒有圖片請求，展開 LoRA 對照由三個請求減為兩個。 [量測與驗收](../validation/simple-example-loading-20261114.md)

14 項後端範例與模板來源測試、32 項相關 Chromium 案例、Vue 型別、正式建置、前端契約、格式與文件連結檢查通過。

<a id="o07"></a>

## 2026-11-14 · O07 FLUX 驗證依賴與 Node 契約測試整理

FLUX 文生圖、LoRA 與圖生圖使用 `backend.schemas.Settings` 驗證引擎 URL，保留 `backend.main.Settings` 相容匯出。以新程序核對 HTTP／HTTPS、尾斜線正規化及帳密、查詢、片段和無效連接埠的拒絕行為，直接驗證輸入時未載入主程式、建立 DATA 或開啟 SQLite。 [原稽核 B3](codebase-audit-20261027.md#b3讓-flux-url-驗證直接依賴純-schema)

API、修補、控制與實驗四支 Node 測試共用載入器。逐支執行並核對原有 158 個斷言，漏列相依、順序錯誤及來源不存在均以退出碼 1 結束。這四支測試、載入器與新增的匯入回歸納入品質清單。 [載入契約](../development/quality-checks.md#node-contract-loader) · [原稽核 B6](codebase-audit-20261027.md#b6共用-node-契約測試的純-ts-載入助手)

後端共 873 項，872 項通過、1 項跳過。文件連結、格式、靜態檢查、Vue 型別、正式建置及 `npm test` 均通過。本輪略過瀏覽器階段。

<a id="o06"></a>

## 2026-11-14 · O06 未完成任務分頁與定位

全域任務抽屜每頁顯示最多 20 筆未完成任務，提供上一頁、下一頁及最早一頁。第一頁另顯示最近 10 筆終態。更新保留目前頁碼，任務減少時自動回到有效頁面。最多監聽當頁前四筆，查閱較早任務時仍以原 UUID 與原引擎顯示並定位。 [任務抽屜分頁契約](../development/list-pagination.md#task-drawer-pagination)

以 25 筆未完成任務、兩個模擬引擎驗證總數、翻頁、最舊的 `unknown` 任務定位、讀取失敗後重試及任務減少後的頁碼。瀏覽器驗證翻頁與定位只送 GET，並以替身記錄進度連線上限及關閉時釋放。報告位於 `runtime/quality/o06-task-drawer-report`。

29 項後端清單與進度測試、4 項相關 Chromium 案例、前端型別／建置／契約、格式與文件連結檢查通過。

<a id="o05"></a>

## 2026-11-14 · O05 現行掃描契約與文件連結檢查

分類容量的現行端點、快照欄位、取消、可靠值與過期規則集中在開發文件。操作指南與介面文件直接連到現行契約。原始 N07 規格、錨點及歷史證據仍可查閱。 [現行掃描契約](../development/storage-scan-api.md) · [N07 歷史規格](#storage-category-api)

品質入口新增本地文件連結檢查，涵蓋 Markdown 標題與 HTML 錨點、相對路徑、圖片及其他資產。外部 URL 與 Git 外的 `runtime/`、`data/` 證據略過。刻意加入失效路徑和錨點時，完整入口在第一階段以退出碼 1 停止，並印出來源位置。 [文件連結檢查](../development/quality-checks.md#document-links)

最終文件檢查通過 116 份文件、1,264 條本地連結。格式、靜態檢查、Vue 型別、正式建置及前端契約均通過。後端共 872 項，871 項通過、1 項跳過。本輪略過瀏覽器階段。

<a id="o04"></a>

## 2026-11-14 · O04 收斂作品庫與工作台的版面規則

作品庫頁尾依寬度換行，分頁按鈕及清單說明保持可操作。超過一頁時，390px 視窗的頁面寬度由 430px 恢復為 390px。詳情標題列可增高，讓收藏、封存與關閉操作在窄視窗完整顯示。清單摘要、對話框外框與工作台欄位的覆蓋規則已合併。窄視窗的架構選單與 FLUX 模式列改為隨內容排列。 [樣式維護](../development/frontend-api.md#layout-styles)

以 390／768／1280／1440／1920px 比對實際尺寸及 computed style。五種寬度的作品庫、詳情、Checkpoint、FLUX 與簡易創作均通過整頁寬度檢查，1280px 以上的量測位置及尺寸一致。分頁測試先重現 430px，再驗證每頁筆數、鍵盤翻頁、重新整理、清單說明、詳情關閉焦點及空搜尋結果。原始量測與失敗證據位於 `runtime/quality/o04-layout` 和 `runtime/quality/o04-before-report`。

型別、建置、格式、lint、前端契約與 33 項相關 Chromium 案例通過。作品庫案例含長名稱、遺失原圖、保存失敗及累積資料時的資源取樣。工作台案例含鍵盤切換架構、條件預覽錯誤、遮罩對齊、簡易創作及 FLUX／Fooocus 原任務恢復。FLUX 擴充與缺模型案例分開使用隔離資料，因前者會登記後者要驗證缺少的模型。報告位於 `runtime/quality/o04-final-gallery-report`、`o04-final-studio-report` 及 `o04-final-flux-report`。

<a id="o03"></a>

## 2026-11-14 · O03 拆分作品詳情的生成與來源面板

`ArtworkSourcesPanel.vue` 接收一筆已載入的唯讀作品紀錄，顯示生成參數、模型與來源快照、原任務連結及各流程可用的下載。它沿用原本的條件圖與參考素材子模組。共用作品型別位於 `artworkRecord.ts`。作品庫保有對話框、分頁、選取、管理操作與未保存草稿，並處理修訂衝突及跨頁還原事件。 [架構](../development/architecture.md#模組責任)

前端型別、建置、格式、lint 與 Node 契約通過。拆分前後在 390／1280／1440／1920px 使用同一個合成作品比較，14 個位置與樣式檢查點及四組截圖雜湊一致。隔離證據位於 `runtime/quality/o03-layout`。

相關瀏覽器案例共 24 項通過，涵蓋鍵盤與焦點、未保存草稿、409 修訂衝突、封存與批次操作、保留精確 seed 的原始下載、模板及資源快照和跨頁還原。合併測試有一項在累積資料出現分頁後觸發既有的 390px 頁尾溢出。以同等資料量對照 `6dc2947` 及拆分後的版本，皆量到頁面寬度 430px。該資源取樣案例在獨立資料重跑通過。報告位於 `runtime/quality/o03-gallery-report`、`o03-source-report`、`o03-sampling-isolated-report` 與 `o03-sampling-layout`。 [O04 頁尾待辦](../planning/roadmap.md#o04)

<a id="o02"></a>

## 2026-11-14 · O02 工作區按需載入與首載預算

系統首頁、作品庫和全域任務抽屜隨入口載入。創作、實驗比較、模型、素材、訓練及設定中的模型路徑與診斷面板在首次開啟時下載。下載期間顯示狀態，失敗或超過 15 秒時提供重新載入目前頁面的操作，瀏覽器沿用既有未保存變更提示。創作工作台載入完成後由 KeepAlive 保留表單。 [前端導覽契約](../development/frontend-api.md#workspace-loading)

同一台 Windows 主機上，初始 JavaScript 由 737,748 降到 240,364 bytes（約少 67%），低於 500 kB 預算。首頁可操作中位數 246 → 236 ms，首次作品庫 101 → 91 ms。首次開模型庫與簡易創作分別多 9 ms 與 24 ms，回到作品庫多 4 ms。 [量測與測試紀錄](../validation/workspace-loading-20261114.md)

<a id="gallery-narrow-layout"></a>

## 2026-11-14 · 桌面作品庫工具列換行

搜尋、收藏與封存篩選、模型篩選、版型選項、清單摘要與排序依可用寬度換行。修正前 390px 視窗因工具列固定同列而將頁面撐到 634px。修正後頁面寬度為 390px，768px 也無橫向溢出，1024／1280／1440／1920px 的工具列維持單列。專案使用範圍為桌面，390px 保留作為窄視窗回歸。 [ROADMAP](../planning/roadmap.md)

Edge Chromium 的作品庫、作品詳情與批次選取共 16 項通過。原 390px 案例通過整頁寬度、搜尋與篩選、收藏、筆記、封存與還原、原圖與設定檔逐位元核對。報告與截圖位於 `runtime/quality/gallery-o01-20261114-report` 及 `gallery-o01-20261114-results`。原問題證據在 `runtime/quality/audit-20261114-results`。 [原回歸案例](../../frontend/tests/artwork-library.spec.ts)

<a id="o01"></a>

## 2026-11-14 · O01 羽化預覽錯誤回覆大小限制

羽化預覽以串流讀取 HTTP 錯誤回覆，超過 64 KiB 時取消讀取並顯示上限。有效 JSON 的 `detail` 字串顯示原訊息，空白或格式無效時顯示通用錯誤。讀取取消會保留原本的中止行為。成功的 PNG 維持 32 MiB 上限及尺寸、半徑與 SHA256 核對。 [羽化預覽契約](../features/inpainting.md#inner-feather-studio-and-history) · [原稽核 B4](codebase-audit-20261027.md#b4限制羽化預覽的錯誤回應大小)

前端契約測試涵蓋跨分塊 UTF-8、恰好 64 KiB、超限後停止讀取、空白與無效 JSON、取消及正常 PNG。型別、建置、格式與 lint 通過。Fooocus 瀏覽器案例補上展開進階設定、自訂尺寸、遮罩預覽與任務歷史的操作後，1440px 與 390px 兩項均通過 PNG 預覽和原任務恢復。隔離報告位於 `runtime/quality/o01-fooocus-20261114-report`。驗收使用模擬引擎。 [Fooocus 回歸案例](../../frontend/tests/fooocus-recovery.spec.ts)

<a id="audit-20261114"></a>

## 2026-11-14 · 整體分析與完成項目歸檔

初次稽核為程式、架構、文件、功能與 UI 的整體抽查，涵蓋前後端入口、任務／資料邊界、主要 Vue 工作台、樣式、功能契約、CI 和介面圖像。當時 ROADMAP 新增 O01–O08 的依據、優先級與完成條件，另有 15 個未完成主項、17 個待驗收子項。已交付的 E02–E04、UX01／UX02、F01–F04 和 N05–N07 的證據另有原始條目。 [初次稽核版本 `c50c8c5`](https://github.com/Zimkjdv/Model-Atelier/blob/c50c8c5/docs/planning/roadmap.md#audit-20261114) · [完成說明](#roadmap-archive-20261114)

### 初次稽核的判斷

- **架構**：Vue／FastAPI／SQLite／獨立 ComfyUI 符合單人本機工作台的需求。AppContext 隔離、不可變快照、UUID 恢復、精確 Seed、分頁與運算租約已有明確邊界。
- **程式**：大型 Vue 元件、跨檔 CSS 覆蓋，以及部分依賴與讀取契約有維護改善空間。
- **功能**：本地創作、專用圖片流程、作品整理、比較、訓練工具與系統管理已有實作。作者資料與品質、真人首次使用及官方 API 另有驗收條件。
- **UI**：主要工作區採一致的桌面視覺規則。當時發現作品庫在窄視窗出現整頁橫向溢出。
- **文件**：目前契約由主題文件維護，待辦和交付證據分別由 ROADMAP 與本檔保存。

### 初次稽核的驗證與限制

- `npm.cmd run build -- --configLoader runner` 通過型別與正式建置，主 JS 為 737.10 kB（gzip 231.71 kB），有大包警告。`npm.cmd test` 通過 API／生命週期、實驗、修補、控制、預檢與配方證據契約。
- `.venv/Scripts/python.exe -m unittest backend.test_app_factory backend.test_workflow_support backend.test_storage_categories` 的 14 項測試通過，留有 Starlette TestClient 的 httpx 棄用提示。
- Edge Chromium 隔離案例中，`artwork-library.spec.ts -g "390px organize"` 的整頁橫向溢出斷言失敗。`ui-redesign.spec.ts -g "display preferences|task drawer"` 選中一項顯示偏好案例並通過。當時的報告位於 Git 外的 `runtime/quality/audit-20261114-report` 和 `runtime/quality/audit-delivered-20261114-report`。
- 三份文件的 281 條本地連結與 `git diff --check` 通過，顯式錨點無重複。當時只做文件更新及抽查。全套後端／瀏覽器、GPU 生成／訓練、真人或實體觸控，以及新的外部條款／API 資料均未納入該次稽核。

### 後續交付

作品庫窄視窗及 O01–O08 已分批完成，各條目保存對應證據。 [作品庫](#gallery-narrow-layout) · [O01](#o01) · [O02](#o02) · [O03](#o03) · [O04](#o04) · [O05](#o05) · [O06](#o06) · [O07](#o07) · [O08](#o08)

## 2026-11-14 · 待辦整併

[ROADMAP](../planning/roadmap.md)集中記錄既有主線、作品庫 390px 重現問題、簡易創作真人驗收與作者資料／試訓／品質工作，並列出條件式補驗和未批准的稽核提案。各歷史批次的配置、驗收證據與當時結論仍可追溯。

<a id="n07"></a>

## 2026-11-14 · N07 分類容量

「系統資訊 → 儲存與目錄」可手動啟動及取消背景掃描。模型與作品依檔案身分去重，分磁碟區回報邏輯大小。掃描保留各分類的可靠快取，並顯示範圍變更、過期、部分失敗與中斷狀態。容器可統計掛載的作品庫。操作與計量範圍見[分類容量](../operations/setup-and-operations.md#storage-categories)。

<a id="n05"></a>

## 2026-11-14 · N05 全域任務抽屜

各頁頂欄可開啟「任務抽屜」，查看未完成的生成任務、最近終態、來源引擎與回報進度。「前往原任務」定位對應工作台，已完成的任務也可前往作品庫匯入。抽屜開啟時接手即時進度監聽，關閉或隱藏分頁時釋放連線。取消、停止與待確認提交的恢復沿用原工作台。

<a id="n06"></a>

## 2026-11-14 · N06 顯示偏好保存

模型清單／卡片、作品固定／瀑布流與一般 Checkpoint 的進階設定／參考素材展開狀態，會在同一瀏覽器重開後還原。舊的展開偏好可沿用。「設定 → 外觀與語言 → 重設顯示偏好」恢復清單、固定排版及收合狀態。顯示偏好使用獨立的版本化瀏覽器儲存，讀取或保存失敗仍可操作。

## 2026-11-13 · 簡易創作與專用工作台

簡易創作在描述空白時停用生成，比例按鈕按寬高比顯示選取狀態，保留原配方的實際尺寸。局部修補、結構引導及畫風／角色參考接入提示詞助手，明確套用時更新正面提示詞。

專用工作台新增草稿、設定檔與比較方案。格式保留流程版本、精確 Seed、素材指紋與模型登記；比較組由使用者手動生成，並沿用原任務 UUID 恢復與作品追溯。見[專用格式與操作](../development/specialized-workflow-formats.md)。

## 2026-11-07 · 根目錄設定與啟動入口分類

根目錄保留 README、AGENTS、Git 設定與 start-all.bat。其餘部署檔移至 deploy/docker，平台依賴移至 requirements，Ruff／Prettier／品質範圍移至 config/quality，三份 PowerShell 啟動器移至 scripts，本檔移至 docs/history。同步更新 CI、明確設定載入、啟動器根目錄解析及文件命令；既有雙擊入口仍可使用。

Docker 前端建置基線原本缺少教學圖片與模型 JSON，已補齊 build stage 的輸入與目錄布局，並排除本機 node_modules／dist。依賴版本、埠、Compose 資料卷與存取限制維持原設定；歷史驗收 JSON 的來源檔名及 hash 保持原值。

驗證：859 項後端測試（1 項既有條件跳過）、格式／靜態檢查、前端型別／建置與 Node 契約通過；另跑 4 項部署瀏覽器案例及 Docker 完整建置／唯讀映像匯入檢查。部署案例原本仍依賴舊 host-bar 與未切換的分頁，已按現行介面更新操作與定位，保留存取拒絕、來源區分、失敗保留快照與無重送斷言。一般瀏覽器全套未重跑，不宣稱完整品質入口通過。

## 2026-11-07 · 文件分類與說明整併

文件入口改為 [分類總覽](../README.md)，操作、功能、開發、規劃與協作指南依用途歸檔。執行環境、裝置與量測說明合併；UI 能力待辦集中到 ROADMAP，已完成的 PC01／PC02 驗收條件由本檔保存。模型、驗收 JSON、教學素材與程式入口維持原路徑；歷史驗收文件只更新受影響的引用。

<a id="pc02"></a>

## 2026-11-07 · PC02 提示詞編輯區整併

將原本位於英文欄位下方的長轉換器，整併為「實際生成提示詞」標題列的「中文轉英文」入口。三個工作台共用同一個編輯區；助手視窗在桌面並排中英、窄版直排，收起格式／保留詞及本機 LLM 設定，頂部關閉與底部套用固定可見。預覽確認後才更新原英文，返回／Escape 保留中文與已完成預覽，背景表單暫停互動；唯讀配方不顯示入口，過期回覆與負面提示詞保護保留。

依使用者回饋移除「用中文，構思你的畫面」宣傳標題，以「提示詞助手」作為唯一可見標題與對話框可讀名稱。

35 個相關 Chromium 案例、前端契約、格式／lint／型別及正式建置通過。新增關閉後續編、焦點還原、短視窗底部操作及樣式不影響工作台寬度的檢查；本機既有轉換 API 回 200，只需重新整理介面。詳見[操作](../features/prompt-converter.md)與[UI 驗收](../validation/prompt-editor-20261107.md)。本次沒有更動後端或重新認列模型品質。

<a id="pc01"></a>

## 2026-10-31 · PC01 本機中文轉英文提示詞

依要求先在 ROADMAP 登記六項驗收條件，再完成獨立 Ollama API 與共用轉換器：簡易創作編輯狀態、一般 Checkpoint 及基礎 FLUX 支援中文、自然英文／標籤、可編輯預覽與明確套用。保留詞逐字補回、Pony 前綴由程式提供，轉換不生成圖片或改負面提示詞。loopback-only、CPU、完成卸載、有限等待、拒絕雲端／redirect／異常回覆及不重試；非同步過期保護與既有配方／任務規則保留。

安裝並核對可攜 Ollama v0.40.13 與 Qwen3.5-2B Q8_0，六個固定案例 CPU 約 7.11–8.92 秒。真實隔離頁面轉換／套用 9.53 秒，圖片任務仍為零。38 後端、32 個不同瀏覽器案例、格式／lint／型別／建置與前端契約通過；無完整全庫或 GPU 共存認證。回歸發現既有 FLUX 測試未展開選單／進階／任務資訊，補上實際操作；另修窄版 FLUX 固定寬工具列及任務狀態列換行，不弱化原斷言。操作與固定模型／輸出／限制見[轉換器](../features/prompt-converter.md)、[驗收紀錄](../validation/prompt-converter-20261031.md)。

原 8000 服務重啟被自動核准審查以 `blocked by policy` 拒絕，仍需使用者重開平台載入新 API；沒有停止舊服務、切換正式資料或提交圖片。新版啟動腳本可啟動／沿用專案已安裝的 Ollama，不新增系統自啟。

### 原驗收條件（已完成）

- [x] **PC01 · 本機小型 LLM 提示詞轉換器**：以 Qwen3.5-2B 為優先實測模型，獨立於 ComfyUI，先提供忠實翻譯及依模型整理格式，不自動增加畫面細節。
  - [x] PC01-01：後端連接本機 LLM，設定服務網址與模型；明確檢查連線、模型是否已安裝、逾時與無效回覆，不自動下載或改用遠端服務。
  - [x] PC01-02：簡易與一般創作工作台提供中文輸入、轉換、英文預覽、手動套用；轉換不提交圖片、不覆寫既有提示詞，錯誤保留輸入。
  - [x] PC01-03：保留人物數量、動作、顏色、否定與現有 LoRA 觸發詞（需列入保留詞欄）；依自然語句／標籤輸出，模型專用前綴由明確規則處理；不擅改負面提示詞。語意只認列固定案例，不保證任意描述。
  - [x] PC01-04：驗證連點、轉換中修改輸入／切換模型／離開頁面造成的過期回覆；配方與原任務保護、未保存警示及明確生成操作仍有效。
  - [x] PC01-05：完成後端契約測試、前端型別／建置與真實瀏覽器操作；涵蓋成功、離線、缺少模型、逾時、異常回覆與窄視窗。
  - [x] PC01-06：實際安裝可用本機模型後，記錄模型／量化／執行裝置、固定中文案例、忠實度與耗時；模擬測試不等於模型品質或 GPU 共存驗收。

啟用紀錄：2026-10-31 自動核准審查以 `blocked by policy` 拒絕重啟現有 8000 服務，當時留下手動切換待辦；2026-11-07 已唯讀確認該平台轉換 API 回 200，本次介面建置更新後重新整理即可。GPU 共存、任意中文語意與出圖品質仍未認列通過。

## 2026-10-31 · 簡易創作預覽與操作區排版

修正簡易預覽固定 480／360px 高度，卻沿用依視窗計算的較大畫布，導致離線錯誤畫布超出容器、與保存按鈕及任務列重疊。容器改為依內容排版，畫布高度限制為 220–520px；保存、來源與任務列保持分隔，窄視窗的欄位及長模型檔名可換行。

23 項受影響瀏覽器案例、型別／正式建置、格式及 lint 通過。新增離線錯誤／已保存圖片兩個版面回歸案例，涵蓋 1280、1440、1920、2732 及 390px；保留重試、保存及來源功能。詳見[驗收紀錄](../validation/simple-preview-20261031.md)。真人新手觀察依使用者要求延後，未勾選。

## 2026-10-30 · 十五份簡易配方與兩個畫風任務

Animagine、Pony、Schnell 各新增四份，先選模型再選五份配方，原三份 v1 與歷史來源保持不變。新增「套用像素風格 LoRA」「參考一張圖片的畫風」簡易入口，固定相容基底／元件，支援描述、參考圖與程度、直接保存及完整轉交進階；缺項列名並開啟正確模型分類。圖片流程沿用專用恢復與還原，不擴大草稿或一般 JSON 交換。

十四份新增模板都完成真實 RTX 3060 生成及保存，發布原始 PNG、完整配方／workflow、精確 Seed、不可變模板來源、權重識別與有限品質觀察，另保留原有畫風對照。同步離線導覽與[方案勾選](../planning/simple-creation-plan.md)，實際驗證與限制見[本輪驗收](../validation/simple-recipes-20261030.md)。真人新手觀察仍待回報，沒有以自動測試代填。

50 項相關後端、33 個不同產品瀏覽器案例、四尺寸離線導覽，以及前端測試／型別建置／格式靜態檢查通過。同步舊參考恢復測試的可見導覽入口，保留原有 UUID／來源／參數檢查；保留既有 Vite 大於 500 kB 提示。後端新來源欄位需重啟平台才生效。

## 2026-10-30 · 簡易創作 11.3 真實範例、證據一致與畫風練習

簡易三卡加入真實原圖預覽與完整紀錄下載，保留原 v1 配方及歷史來源，新增觀察另存版本化索引。後端的 `preset.validation` 同時提供進階摘要及詳情；目前取樣修改、LoRA 與圖片流程另列範圍，移除僅以 Pony ID 判定實測的特判。模板快照中的原文字明示為發佈時說明。

RTX 3060 上新生成三份原配方與 IP-Adapter 權重 0／0.6 對照，共五個唯一 UUID／五件作品；參考素材為本輪自產圖。另發布兩張既有原生像素 LoRA 的自編提示詞對照。PNG bytes、原配方／workflow、精確 Seed、元件 SHA256、模板版本、環境及瑕疵觀察均保留，不以 fixture、風景或出圖成功認列指定角色／作者品質。

HTML 補三份完整英文配方與兩份進階畫風練習，新增簡易截圖並重拍進階及修補截圖；修正局部修補誤稱輸出沿用原圖的標籤，說明遮罩使用原圖像素、輸出另選。進階練習保留 LoRA 原生鍵名相容及單張 SDXL Plus ViT-H 的組合限制，尚非新增簡易模式任務卡。

23 項相關後端、20 個不同產品瀏覽器案例及 4 個四尺寸離線導覽案例通過；前端 `npm test`、型別／正式建置與格式／靜態檢查通過。新增範例完整性測試、證據顯示、範例 UI 與相應測試納入明確檢查範圍；未改 formatter 規則。保留既有 Vite bundle 大於 500 kB 提示；沒有宣稱全站回歸或真人新手測試通過。

[11.3 清單已勾選](../planning/simple-creation-plan.md#113-內容與品質)，[原圖、實測條件及限制](../validation/simple-content-20261030.md)獨立保存。真人觀察、指定角色身份及作者相似度仍待使用者驗收。

## 2026-10-30 · 簡易創作 11.1／11.2 操作與模板來源

補上四步進度、唯讀原配方／套用後修改／編輯描述／還原設定，取代修改前先確認；目前表單與舊任務結果分開提示。缺少或登記不匹配的模型與 FLUX 四元件逐項列名，處理入口開啟模型庫對應分類，返回保留選卡及描述；普通模型庫導航仍回到原有 Checkpoint 預設分類。

三份起始配方共用版本化登錄檔，後端在新任務建立時凍結模板 ID／版本、原配方、元件要求、配置證據文件、SHA256 與實際修改欄位；作品保存同一不可變來源。任務、簡易結果及作品詳情可展開，進階轉交、草稿重載、任務／作品還原及再生成保留選定模板。原 UUID 恢復不重讀新配方或改寫舊快照，移除／更換來源會拒絕；舊資料不補造來源，一般設定 JSON 匯入不攜帶來源。

來源涉及提交、保存及還原，新增模組／測試與此次修改的作品保存及創作設定檔納入明確格式檢查範圍；既有兩檔的純格式整理另行提交，已核對 Python／TypeScript AST 等價。

110 項相關後端測試、前端 `npm test`、型別與正式建置、格式／靜態檢查通過。最終簡易模式瀏覽器 14 項通過；另有作品詳情／素材帶入 6 項通過，共 20 個不同案例，含 1440／390px 的操作、保存、修改再生成、草稿及離線還原。最新報告／截圖在忽略的 `runtime/quality/simple-11-delivery-report`、`simple-11-delivery-results`；另六項在 `simple-11-final-report`、`simple-11-final-results`。保留既有 Vite bundle 大於 500 kB 提示，未宣稱全站回歸通過。

同步[方案驗收清單](../planning/simple-creation-plan.md#11-驗收清單)、架構、前端文件及使用者導覽。11.1 程式操作與 11.2 資料功能已勾選；真人新手觀察仍待執行。沒有 GPU 畫質、真實範例圖或新手理解程度的新增驗收，11.3 品質及圖文同步待辦保留。後端更新需重啟平台才生效。

## 2026-10-30 · 簡易創作分頁第一版

新增 `#/studio/simple` 與「簡易創作／進階工作台」模式分頁；首次點創作預設簡易模式，之後記住偏好，明確工作台網址、模型／素材帶入及作品還原保留原路線。Animagine 4.0 Opt、Pony V6 XL 與 FLUX.1 Schnell 提供固定正方形起始配方，以 manifest 的登記 hash／架構匹配模型或四元件，Checkpoint 參數沿用後端 profile，不因同名檔案猜測相容。

可編輯實際英文提示詞、查看完整設定、明確換 Seed、轉交對應進階工作台與直接保存完成結果。兩種模式共用 GenerationPanel、預檢、原請求恢復、StudioPreview 與既有作品匯入 API；快取面板重新啟用時重讀共用恢復欄位。轉交保留精確 Seed 與設定，取消覆寫保留原內容，文字配方不繼承先前圖片重繪目的。

型別與正式建置（此環境使用 `npm.cmd run build -- --configLoader runner`）、`npm test`、格式與靜態檢查通過。最終新增 9 項隔離瀏覽器案例通過，涵蓋三種模型的合成引擎提交、保存、轉交、來源變更、原請求恢復、1440／390px 無橫溢及整個 app shell 的所選 axe 自動規則。報告與截圖位於忽略的 `runtime/quality/simple-creation-delivery-report`、`simple-creation-delivery-results`；保留既有 Vite bundle 大於 500 kB 提示。

擴大創作／介面回歸為 23／24 項通過。未通過的是既有 `ui-redesign.spec.ts` 訓練匯出案例仍找「資料出口檢查」，未修改的正式訓練頁已使用「匯出資料包」；保留原失敗證據，沒有停用或弱化檢查。本輪沒有宣稱全套回歸通過。

同步[改善方案與驗收勾選](../planning/simple-creation-plan.md)、前端文件與使用者導覽。此版未附真實範例圖、未做 GPU 畫質或真人新手驗收，尚無任意翻譯、更多比例、風格 LoRA／IP-Adapter 簡易模板與模板來源版本獨立持久化；原有進階驗證摘要問題保留待辦。既有導覽截圖尚未重拍，正文已註明。

<a id="ux02"></a>

## 2026-10-30 · UX02 訓練審查窄視窗主圖與操作排列

原 390px 審查案例重現主圖 0×0：內容寬 254px，固定三欄為 `180px 21px 21px`，42px 主圖卡片被內距耗盡。修正 `redesign.css` 的審查區：視窗 1000px 以下改為單欄，依 DOM 順序顯示縮圖導覽、原圖、標註表單；縮圖改為自動分欄的有限高度列表，卡片內距縮為 16px，候選進度文字分行。較寬視窗保留原三欄，不隱藏圖片、欄位、篩選、版本或缺項操作。

UX02-01 已驗收：同類隔離自製色塊資料在 390／768／1000px 的主圖分別為 220×220、598×598、830×830；1001px 回到三欄，主圖 284.5×284.5。新案例核對本次匯入 UUID、原圖完成解碼、主圖至少 200×200 且可捲入視窗、三區不重疊，以及展開篩選／標註／版本後無整頁橫溢。搜尋無結果仍保留已選圖片與未保存描述，最終 test 不請求圖片且欄位停用，未保存內容仍阻止匯出。

實際驗證分兩批共 14 個不同案例通過：原審查完整流程 1440／390px（保存修訂、舊修訂不變、未知匯出查回、409 衝突保留草稿、axe 與無橫溢）、UX01 五項候選／阻擋回歸、1280×800／1440×900／1920×1080 四階段矩陣，以及新增四個寬度案例。新增測試初版曾量到上一資料集的同名原圖，已改等本次匯入回應與圖片來源匹配後量測；原有功能斷言未刪改。前端型別、正式建置、CSS lint 與修改檔格式檢查通過；保留既有 Vite 大於 500 kB bundle 提示。最終新增案例報告與截圖保留於忽略的 `runtime/quality/ux02-verified-report`、`ux02-verified-results`；原流程與桌面回歸在 `ux02-report`、`ux02-results`，早期失敗紀錄未作為通過證據。

同步訓練文件與教學文字；桌面截圖及原始 preview 不變。沒有修改後端判定、資料格式或正式資料，沒有 GPU 生成／訓練，也不據此宣稱全站手機版或實機觸控通過。

<a id="ux01"></a>

## 2026-10-30 · UX01 訓練候選審查進度與出口狀態

修正原來混合清單可同時顯示「3 / 6 已審查、0 張待補」及出口通過的口徑差異。`TrainingDatasets` 只以已保存修訂的 train 集合與後端 `caption_review_required` 計算標註通過數；rejected、空描述或缺審查人不當成通過。候選待處理數依後端逐圖阻擋去重，開發評估／最終評估／排除另列，保留圖或資料集阻擋與完整出口狀態分開呈現。沒有候選時明示空狀態，不顯示假完成進度。

UX01-01 已驗收：3 train＋1 validation＋1 test＋1 excluded 顯示 3 / 3 候選通過；未保存的用途／標註編輯不改寫保存版統計，且匯出保持停用。來源與角色缺項、實際原圖 bytes 改變、資料集層級阻擋仍阻止匯出，最終 test 不請求圖片、不編輯、不提升為 train。導覽的第二個全圖進度改為同口徑候選摘要，非候選不再描述為已檢查。

前端型別與正式建置、30 項後端資料／審查測試通過；五個新瀏覽器案例加原桌面審查及三尺寸四階段矩陣共 9 項通過，原兩個缺項導覽案例另已通過。既有審查測試改用目前折疊入口與分階段操作，原斷言保留。原 390px 案例因固定三欄造成主圖 0×0 而失敗，已另列 [UX02](../planning/roadmap.md#ux02)，沒有停用或弱化該檢查，也未宣稱全套或手機版通過。Vite 保留既有大於 500 kB bundle 提示。

教學文字與兩張審查／匯出截圖同步更新。沒有修改後端判定、資料格式、正式資料或原始 preview，沒有啟動 GPU 生成或訓練。

## 2026-10-30 · 新版圖文教學與流程核對

依目前正式桌面前端重寫 `docs/guide`，以八個主要入口、五種創作目的、作品選取後再並排比較、四階段訓練、系統四分頁及設定五分類說明操作。重新拍攝隔離示範畫面，替換舊布局，移除個人原圖路徑及過期測試編號；保留離線閱讀、全尺寸放大、鍵盤操作與列印。

重寫時確認訓練審查進度與出口檢查使用不同集合，混合清單可同時顯示「3 / 6 已審查、0 張待補」及出口通過，已記為 [UX01 待辦](../planning/roadmap.md#ux01)。本輪不改產品程式、原始 preview、正式資料或驗收 JSON，也不新增 GPU 生成／訓練結論。

## 2026-10-29 · 文件整併與閱讀入口

README 收斂為入門與能力邊界，完整目錄由文件索引維護。操作、架構、前端生命週期、工作流程與 UI 報告按主題合併，已搬內容的連結與錨點同步更新。模型授權、程式直接引用的驗收路徑及各次真實 GPU 證據保持獨立；沒有修改功能、來源判定或未完成狀態。

追蹤的 Markdown 由 145 份整理為 106 份；UI 文件由 16 份收斂為 5 份，三份上游研究合併為一份。文件索引涵蓋全部保留的主題與證據文件，原 preview 與機器可讀驗收資料不變。

本檔移除重複嵌入的整份 README／ROADMAP 及逐 commit 全文 diff，改連到固定 Git 歷史；原驗收條目與有效 ID 仍保留於下方。這是文件整理，不是新一輪 GPU／訓練或產品回歸驗收。

## 2026-10-28–29 · 桌面 UI 與主要操作流程

依原始 preview 完成創作、作品／素材、模型庫、四階段訓練、設定及系統資訊的正式整合，保留既有後端、安全限制、來源快照與精確 Seed。後續補回主舞台結果、模型分類版型／同步、素材詳情、空狀態、欄位預檢、訓練摘要及設定交換引導；作品選取先顯示批次工具列，再由明確操作進入比較。

創作五目的、模型五分類兩版型及訓練四階段以 1280×800、1440×900、1920×1080 為主要桌面範圍。後續另整理名稱 tooltip、卡片等高、詳情視窗與操作區。各批次的合成 fixture、真實既有資料唯讀檢查、未執行 GPU 的界線分開見 [交付現況](../ui-redesign/INTEGRATION-NOTES.md) 與 [驗收及證據](../ui-redesign/ACCEPTANCE.md)，不把不同批測試數加成一次全站結果。

N05 全域任務抽屜、N06 偏好保存及 N07 分類容量仍是 [獨立未完成能力](../planning/roadmap.md#backend-backlog)。最後操作區美化為 `e7597ce`；`622d5e3` 刪除六張無引用且內容相同的舊截圖，本機另清除可重建的測試產物，保留目前規劃與證據。

## 2026-10-27 · 文件整理與進度同步

- 統一根目錄文件為 `README.md`、`docs/planning/roadmap.md`、`docs/history/changelog.md`，同步文件及 HTML 教學中的檔名引用，保留既有驗收錨點。
- README 集中呈現 RTX 4080、FLUX、模型來源及訓練進度；將已完成的首輪開發順序改為資料審查、明確試訓及獨立品質評估步驟。
- ROADMAP 依外部來源、圖片審查、觸控設備與官方服務條件整理下一步。未完成數維持 **10 主項／11 子項（21 框）**，M01／M02 仍未通過完整驗收。
- 本次為文件整理，未新增 GPU、訓練或品質驗收；2026-10-26 的硬體與來源追查結果見下方原始紀錄。

近期紀錄：[E02 RTX 4080](#e02) · [E03 兩機比較](#e03) · [E04 推論／訓練資源](#e04) · [M01 補查](../models/pony-v6-xl-license-followup-20261026.md) · [M02 補查](../models/flux-encoder-lineage-followup-20261026.md)。

<a id="m02-source-audit"></a>

## 2026-10-26 · M02 編碼器發布追溯與 CLIP 全張量對應（完整驗收仍待來源）

M01 已先以 `bab29c6` 提交並推送，再開始本批。補齊 CLIP-L／scaled T5 首次發布提交及固定 LFS hash，確認整合卡 Apache-2.0 標記在後續 README 提交加入。查過五個祖先提交、相關討論、BFL 固定呼叫及 Comfy-Org 公開轉換工具，仍缺發布者把兩份固定輸出綁至實際上游 revision／腳本／完整參數與適用條款的紀錄。

本機核對器擴充兩個獨立編碼器，完整 SHA256 通過；保存 CLIP 196 個 F16 張量及 T5 389 張量的內容指紋、168 個 F32 scalar scale 與空 FP8 marker。新增 CPU／NumPy 候選比對器，以嚴格 HTTPS Range 串流讀取 OpenAI 固定修訂的 492,241,920 bytes 文字權重，全部 196 張量 F32 → F16 後與本機逐位元一致；只主張候選數值對應，不冒稱讀完官方全檔或找到發布者實際 recipe。沒有保存另一份模型、啟動 GPU 任務或回寫歷史 provenance。

137 項相關測試（1 既有跳過）、格式／靜態／Vue 型別通過。見 [公開來源、數值對應與重跑](../models/flux-encoder-lineage-followup-20261026.md)、[完整 JSON 證據](../validation/flux-encoder-audit-20261026.json)。清冊追加發布提交／指紋／證據，CLIP 的候選數值驗證為 true、歷史輸入確認為 false；兩個編碼器的 `terms_verified`、`conversion_lineage_verified` 均維持 false。**M02 的補查與工具完成，完整驗收仍受外部來源證據限制，主項／子項不勾選**；未完成總數仍為 10 主項／11 子項。

早期 F02 查核及本次未結案條件可追溯至下列紀錄。 [逐元件條款](../models/flux-component-licenses.md) · [F02 實測](#f02) · [M02 待驗收](../planning/roadmap.md#m02)

<a id="m01-source-audit"></a>

## 2026-10-26 · M01 作者 V6 聲明補查與元件指紋（完整驗收仍待來源）

新增作者官網真正 V6 專頁的修改版 Fair AI 聲明，與固定 HF 的 Open RAIL-M 標記、相同 SHA256 的 Civitai 發布、官網 V7／Pony License 及六筆未被 owner 採納的 discussion／PR 分開核對。官網 V6 與 Civitai 的具名特許句不完全相同，不推定優先序或特許取消。可變 HTML 的 Cloudflare email 編碼不當成授權變更，另保存有定義的 License 片段指紋。

新增無 GPU／模型載入的本機 safetensors 串流核對器：完整 Pony SHA256 通過，2,515 個 F16 張量分為 diffusion 1,680、CLIP-L 197、CLIP-G 390、VAE 248，保存排序後內容指紋。檔內 metadata 沒有精確上游／授權，不能依 `v6-full-te` 名稱推導來源。模型 manifest 追加本次來源及證據連結，未改固定下載、權重、原 provenance 或正式 DATA。

77 項相關測試（1 既有跳過）、格式／靜態／Vue 型別通過。見 [第一手補查與重跑](../models/pony-v6-xl-license-followup-20261026.md)、[JSON](../validation/pony-license-audit-20261026.json)。**本次工具與公開資料補查完成，但固定 HF／作者聲明的適用關係、內含元件精確 revision 仍需發布者證據，M01 與 `terms_verified` 不勾選／不改 true**。未完成總數維持 10 主項／11 子項；先提交並推送本批結果後，再接續 M02，不以程式測試替代授權驗收。

首次固定修訂與條文核對另有 2026-10-23 紀錄。 [M01 初次查核](#m01-initial-source-audit) · [M01 待驗收](../planning/roadmap.md#m01)

## 2026-10-26 · E04 推論／訓練資源分開登記與 CP950 修復

E03 已先以 `3cce745` commit／push。新增唯讀訓練資源匯出器，核對原 manifest、最終完整步數、產物 receipt／hash 及程序／租約釋放，保留環境／資料／基底／完整 trainer arguments、實際 bucket、程式／日誌 hash；allocator、程序 RSS／Windows peak working set 與整卡取樣分開，未知保持 null。九筆 RTX 4080 推論獨立登記，不拿推論結果替代訓練。

修復搬移後獨立 trainer Python／editable 路徑並核對 lock、乾淨 sd-scripts 及離線 tokenizer。只用自製幾何 train／validation／test，各一張且只有 train 進 trainer；新增真正 1024 PNG fixture。RTX 4080 的 512／1024、UNet LoRA rank 4／batch 1／fp16 各完成 3 更新、最終完整狀態與 LoRA hash；worker elapsed 53.797／52.219 秒，Torch allocated 峰值約 5.21／5.81 GiB。兩次不同快取、僅三步，不能認列尺寸效能排行、最低容量或作者品質。

首次 512 run 因隔離 `-I` 忽略 `PYTHONIOENCODING`、CP950 無法列印 trainer 日文而失敗，保留原紀錄並確認釋放資源。最小回歸先重現同一字元失敗，再於 worker 起點明確將 stdout／stderr 設為 UTF-8；回歸及新 UUID 真實訓練成功。沒有修改固定上游、覆寫歷史 run 或批准作者圖；結束後恢復本機 ComfyUI，平台確認 CUDA 連線。

最終空閒狀態下 798 項後端（1 既有跳過）、格式／靜態／型別、前端建置與契約全部通過；本項明確使用 --skip-browser，E02 的 122 項 Chromium 基線沿用，本項沒有前端變更。先前與真實訓練並行的回歸因運算互斥拒絕模擬提交而失敗，保留該輸出並於租約釋放後重新完整驗證，未移除互斥機制。見 [資源與失敗紀錄](../validation/hardware-resources-20261026.md)、[JSON](../validation/hardware-resources-20261026.json)。ROADMAP 保留 10 主項／11 子項（21 框），E02 → E03 → E04 各自 commit／push。

<a id="e04"></a>

- [x] **E04 · 補齊推論與訓練各自的資源實測**
  - [x] 驗收 E04-01：保留硬體、環境、流程、模型與測量定義；新增工作負載及 RTX 4080 結果各自登記。
  - [x] 驗收 E04-02：訓練實測依 T01／T03 決策另建紀錄，不以推論量測替代；不可得欄位保持未知。

## 2026-10-26 · E03 相同條件比較與獨立較高負載

E02 已先以 `a74dfbe` commit／push。讀取 RTX 3060 原始 Pony 報告／成功 history，與 RTX 4080 新引擎程序第一次相同配置生成比較；固定權重完整 SHA256、模型／CLIP／VAE dtype、768²／20 步／精確 seed／batch 1／無附加元件及完整七節點圖均匹配。原 history 耗時 22.551／9.380 秒，單次比例 2.4042，保留 OS／驅動及背景負載差異；未回填舊任務量測、未把整卡取樣視為任務峰值。

RTX 4080 另完成 1536²／30 步／batch 1，原圖、完整 workflow／設定與版本還原通過；15.171 秒引擎耗時使用 baseline 後的模型快取，獨立保存，不混入冷載入對照。新增唯讀比較器，精度／快取／來源／hash 未知、設定或 workflow 不同時不提供時間比，訓練不混用。見 [紀錄](../validation/hardware-comparison-20261026.md)、[JSON](../validation/hardware-comparison-20261026.json)。

格式／靜態／Vue 型別與 38 項相關回歸通過；E02 完整 784 項後端及 122 項 Chromium 基線沿用。本項沒有修改前端或生成協調／背景取樣。ROADMAP 保留 11 主項／13 子項，E04 待本項 commit／push 後開始。

<a id="e03"></a>

- [x] **E03 · 兩台主機相同設定比較及 RTX 4080 較高負載驗收**
  - [x] 驗收 E03-01：先以相同模型、精度、尺寸、seed、步數、batch、附加元件及載入條件比較耗時與資源。
  - [x] 驗收 E03-02：另存 RTX 4080 較高負載結果，不把它當成 RTX 3060 門檻或宣稱所有 NVIDIA 顯卡皆相容。

## 2026-10-26 · E02 RTX 4080 搬移與基本流程驗收

修復搬移後平台／ComfyUI Python 3.12 環境的舊使用者路徑，前端重新安裝及建置。實機記錄 Windows 11、RTX 4080／16 GiB、約 64 GiB RAM、磁碟、617.42 驅動、Torch 2.14.0+cu130／CUDA 13.0 與固定 ComfyUI commit；新增可重跑的硬體快照及既有驗收器入口。

八個固定案例通過：Pony／Animagine 文生圖、有序雙 LoRA、圖生圖、一般／羽化修補、Canny、單張 adapter。每例確認原 UUID／成功 history、原圖 hash／完整 workflow／版本與精確 seed 還原；引擎離線後八份原報告全部 GET-only 核對通過。Chromium 1440px／390px 核對系統 GPU、原圖預覽及載入表單，沒有生成請求。Canny 因搬移後元件登記缺漏的預檢失敗保留，補登固定身分後新報告通過。

完整品質入口：784 項後端（1 既有跳過）、格式／靜態／型別／建置／契約及 122 項 Chromium 通過。幾何參考圖不代表作者品質，整卡觀察值不代表任務峰值；未測變體、較高負載及訓練另行登記。見 [實機紀錄](../validation/rtx4080-workflows-20261026.md)、[可解析證據](../validation/rtx4080-workflows-20261026.json)。ROADMAP 保留 12 主項／15 子項，E03 待本項 commit／push 後開始。

<a id="e02"></a>

- [x] **E02 · RTX 4080 主機基本功能與工作流程實測**
  - [x] 驗收 E02-01：在該機器記錄實際 GPU／VRAM／RAM／磁碟、驅動、PyTorch／CUDA／ComfyUI 版本。
  - [x] 驗收 E02-02：重跑 RTX 3060 已驗收的基本操作與相同工作流程，保存模型版本、設定、結果及失敗原因。

## 2026-10-25 · F04 獨立 Schnell LoRA 與原生圖生圖

F03 已先以 `6ac8bae` commit／push，才接續本項；其 [GitHub Actions](https://github.com/Zimkjdv/Model-Atelier/actions/runs/40166211208)亦已確認通過。新增兩個明確版本的 FLUX 流程、獨立草稿格式／revision、UUID 端點復原、元件與 LoRA 快照、原圖正規化／一次上傳／本機保存、完整作品還原及唯讀匯出；Vue 介面提供 LoRA／圖生圖子頁，保留舊純文生圖與未保存內容。

固定 PVC LoRA 全檔 SHA256 通過，RTX 3060／約 64 GiB RAM、512×512／4 步／主模型 FP8／CPU 編碼器完成四個 HTTP 實機案例：強度 0／0.7，及兩張自製幾何原圖。原生 LoRA 觀察到 304 個參數 patch，RGB 像素差異、四份作品／來源快照與引擎離線後 GET 核對通過，各只提交一次。未知／SDXL／Dev LoRA、Redux／IP-Adapter、LoRA＋原圖混用及未驗收配置不啟用；幾何圖重繪不認列動漫畫風或角色品質。作者圖片後續需先審查及確認獨立保留圖。

沿用原生節點與既有下載器，新增約 164 MiB 權重，未導入額外推論框架或開始訓練。模型卡宣告 Apache-2.0，但沒有獨立完整條款及全部資料權利鏈證明，manifest `terms_verified` 保持 false；M02 也保留。操作見 [F04](../models/flux-extensions.md)，[實機／介面證據](../validation/flux-extensions-20261025.md)。

本機完整 780 項後端測試（1 既有跳過）通過，另新增清理後資料庫保護回歸，含此項的 38 項相關測試（1 既有跳過）通過；格式／型別／建置／契約及 122 項 Chromium 通過，1,062 個 Markdown 本機連結有效。完成項移至本檔，ROADMAP 保留 13 主項／17 子項未完成。

<a id="f04"></a>

- [x] **F04 · FLUX LoRA 與參考圖能力逐項接入**
  - [x] 驗收 F04-01：以此架構可用的 LoRA 獨立驗證相容性、版本與工作流程。
  - [x] 驗收 F04-02：參考圖能力另立流程與實測；未知或未驗證能力保持停用，不沿用 SDXL 驗收。

## 2026-10-25 · F03 平台 FLUX 生成、保存、離線與失敗復原

固定四份權重完整 SHA256 通過後，使用獨立 loopback HTTP 引擎與全新 DATA／SQLite，RTX 3060／約 64 GiB RAM 完成 512×512／4 步／主模型 FP8 e4m3fn／CPU 編碼器的單次提交、作品保存、完整設定還原與停止引擎後的唯讀驗證。另實測損壞模型載入失敗、極小程序配額下實際 CUDA OOM、明確新 UUID 的快取重試，以及故意遺失回覆後查回原 UUID；五個案例各僅一次 `/prompt`。保留完整錯誤、工作流程、四元件及環境快照，未認列自然顯存門檻、其他配置或動漫品質。

新增驗收 CLI、只限獨立程序的故障測試及回歸；明確指定 ComfyUI database URL，避免其舊資料庫自動遷移，最終測試前後原資料庫 hash 相同。也依 F02 CI 的實際 traceback 修正 Windows 8.3／非正規 TEMP 路徑比較，保留逸出檢查。操作見 [F03](../models/flux-workflow.md#generation-acceptance)，[實測與限制](../validation/flux-generation-20261025.md)。

完整本機檢查：775 項後端（1 既有跳過）、格式／型別／建置／契約及 120 項 Chromium 通過；1,033 個 Markdown 本機連結無誤。ROADMAP 僅保留 14 主項／19 子項未完成，F04 接續獨立實作。

<a id="f03"></a>

- [x] **F03 · FLUX 載入、生成、結果保存及 OOM 實機驗收**
  - [x] 驗收 F03-01：固定模型／元件與完整參數，驗證載入、單次提交、作品保存、設定還原及離線讀取。
  - [x] 驗收 F03-02：驗證載入失敗與記憶體不足的原設定／錯誤保存及明確重試，未知回應不重送。

## 2026-10-25 · F02 實際精度／卸載、資源與元件條款

F01 已先以 `5076208` commit／push。新增固定原生節點量測工具、檔案標頭的混合 dtype 盤點、實際 cast／參數裝置觀察、有界 RSS／整卡取樣及程序 CUDA allocator 最高值。先核對完整權重 hash、引擎停止及運算租約，獨立 worker 明確使用 CPU 編碼器、FP8 主模型與 512×512／batch 1／4 步，失敗／逾時保留回執，只停止自己擁有的程序。

RTX 3060／約 64 GiB RAM 完成兩次原生案例，約 59／56 秒，輸出 PNG hash 相同；觀察到 FP8 權重由 CPU／CUDA 轉成 CUDA BF16，以及 CPU 常駐權重。程序 RSS 取樣最高約 36–37 GiB，整卡取樣最高約 11.4–11.6 GiB，不能承諾 32 GiB RAM、其他尺寸或最低硬體需求。條款清冊讀取 BFL／OpenAI／Google 一手全文與模型卡，CLIP／T5 的確切轉檔來源仍未證明，新增 M02 保留 false，不回填 F01 歷史側錄。見 [操作](../models/flux-runtime-observation.md)、[實測](../validation/flux-runtime-20261025.md)、[條款](../models/flux-component-licenses.md)。

770 項後端（1 既有跳過）、型別／建置／契約及全部 120 項 Chromium 分四批通過。另依實際 Windows CI 的 `net::ERR_NO_BUFFER_SPACE` 及 480 秒總截止，將完整入口改為每六份 spec 使用新程序／埠與獨立證據目錄，保留單案限制及零重試；[診斷與驗證](../validation/windows-ci.md#browser-batching-20261025)。平台 HTTP／作品保存／離線還原／OOM 仍留 F03，沒有作者圖訓練或品質認列。

<a id="f02"></a>

- [x] **F02 · 實際精度、卸載、資源與元件授權核對**
  - [x] 驗收 F02-01：逐一記錄主模型、VAE、CLIP-L、T5 的來源、條款及使用條件。
  - [x] 驗收 F02-02：實測實際精度、卸載與 GPU／RAM 需求；引擎旗標不是實際執行證據，不可得值保持未知。

## 2026-10-25 · F01 固定 FLUX 四元件來源與安裝

使用者完成官方 Hugging Face 存取及本機 CLI 登入後，固定 BFL 主模型／VAE、ComfyUI 範例編碼器四個來源 HEAD 均為 200。新增 `scripts.install_flux` 的整體來源／容量 check、有限續傳 install 與離線完整 verify；沿用共用下載器，固定 revision／bytes／SHA256、每磁碟區 2 GiB 預留、安裝鎖及不覆寫正式檔。憑證只從官方本機位置讀取，不寫進報告，CDN 與公開編碼器不收到 token。

本機實際下載四份共 29,521,303,916 bytes，各自完整 SHA256 通過並保存來源側錄。761 項後端（1 既有跳過）、格式／型別／建置／契約、三項模型庫桌面／窄版含 axe 檢查通過；最終 48 項安裝／預檢回歸（1 既有跳過）亦通過。本項沒有載入 GPU，不認列 F02／F03；授權待核對欄位保留。操作見 [F01](../models/flux-installation.md)、[實際證據](../validation/flux-installation-20261025.md)。另補上 [另一台 Windows 主機部署](../operations/setup-and-operations.md#部署至另一台-windows主機)的資料搬移與環境重建步驟。

<a id="f01"></a>

- [x] **F01 · 固定 FLUX 權重的來源存取與本地安裝**
  - [x] 驗收 F01-01：先取得固定 BFL 主模型／VAE 的合法來源存取，再重新檢查動態磁碟容量及完整元件。
  - [x] 驗收 F01-02：依固定來源／修訂驗證大小與 SHA256；來源選型、預檢與專用表單完成不等於權重已安裝。

## 2026-10-25 · T08 訓練紀錄與診斷報告

T07 已先以 `e09fa3b` commit／push，才新增已登記原 run 的唯讀報告：固定參數／來源 hash、狀態／資源、resume 與產物回執，最多 1 MiB；預設排除圖片、caption、路徑、GPU UUID 與日誌，另選才附日誌尾段。下載保存預覽的原始 bytes，改選 run／資料範圍清除舊預覽，未知／損壞紀錄保留，不重送或重跑。

746 項完整後端（1 既有跳過）、格式／型別／建置／契約通過；本項採 8 項訓練相關 Chromium 回歸（含 axe 與 390px），不宣稱重跑整站瀏覽器。最後未知狀態保護另經 15 項相關後端及靜態檢查。原生平台只讀既有幾何圖 run，兩種寬度各 17,140 bytes 的下載與預覽 SHA 一致，零 API 寫入、原紀錄不變、沒有新訓練／生成。見 [操作](../training/workspace.md#t08-訓練報告)、[有限驗收](../validation/training-workspace-20261025.md#t08-report)。

HTML 教學新增報告截圖與步驟。依使用者補充，另記錄 [FLUX／3060 官方資料與前置判斷](../models/flux-rtx3060-planning.md)：下一輪建議 F01 → F04，需量化／卸載或 4080 時先說明，GGUF 尚未整合／安裝，不認列固定權重或 GPU 驗收。

<a id="t08"></a>

- [x] **T08 · 訓練紀錄與診斷報告匯出**
  - [x] 驗收 T08-01：提供已登記原 run 的唯讀、有界報告與可下載 JSON，保存來源／設定／狀態／資源及產物關係，區分觀察與完整性驗證。
  - [x] 驗收 T08-02：明確預覽資料範圍與選擇性日誌，不讀原圖／權重、不啟動 worker／引擎、不自動重送；未知／損壞紀錄與容器邊界保留。

## 2026-10-25 · T07 訓練資料缺項搜尋與定位

T05 資料審查加入圖片 ID／檔名／群組搜尋、用途／已保存缺項篩選、跨頁定位與下一張阻擋缺項；完整問題分頁取代前 200 項截斷。資料集層級提醒獨立顯示，篩選與定位保留未保存標註，final test 仍不預覽。教學文字與截圖同步更新。

739 項後端（1 既有跳過）、格式／型別／建置與契約通過；完整 Chromium 117 項通過、1 項既有模型庫案例在最後唯讀 `/qa/state` 遇到 ECONNRESET，獨立重驗同案例通過。新增桌面／390px 操作及 axe 均通過，125 張自製圖核對 244 個缺項可完整定位，沒有作者圖審查／訓練或生成。見 [操作](../training/workspace.md#t07-缺項導覽)與[驗收](../validation/training-workspace-20261025.md#t07-navigation)。

<a id="t07"></a>

- [x] **T07 · 訓練資料缺項篩選與圖片定位**
  - [x] 驗收 T07-01：依後端已保存檢查提供 ID／檔名／群組搜尋、用途／缺項篩選及完整分頁，保留資料集層級問題與未保存標註。
  - [x] 驗收 T07-02：跨頁定位／下一缺項不改標註或批准資料；桌面／390px、鍵盤及 final test 不預覽邊界通過。


## 2026-10-25 · 離線 HTML 圖文使用教學

新增 [圖文教學](../guide/index.html)，依操作目的說明啟動、生成、單張參考、T05 資料審查、T06 訓練／停止／續訓、產物比較與備份，包含五張真實介面截圖、流程圖、參數解釋與疑難排解。支援桌面／窄視窗、圖片放大、鍵盤操作與列印／另存 PDF，不依賴外部資源；圖片明確區分隔離示範與幾何圖技術驗收，未使用作者圖。README／文件索引新增入口，深入規格仍連回既有 Markdown。

## 2026-10-25 · T06 原生訓練控制與產物操作網頁

T05 已先以 `29715e7` commit／push，再接上 T03 的凍結準備、明確單次開始、停止、新 UUID 續訓與狀態／資源／日誌，以及 T04 校驗安裝、模型庫來源回登及固定比較。背景請求先落帳，未知結果只查原 UUID；啟動標記避免重送，容器／非 Windows／任意旗標不進 trainer。R02 study 隨來源封存，worker 無法建立時正確 failed 並釋放控制端身分。

RTX 3060 原生網頁實測自製幾何圖：原 run 保存至第 2 步後停止，從 step-1 建新 run，明確開始剩餘 5 更新並確認全程 step 6、程序／租約釋放、產物 hash／安裝、來源回登及六份方案保存；沒有生成比較圖或訓練作者圖。只啟停自己的驗收平台／引擎，原本離線的引擎狀態已恢復。另補 T05 候選圖不可在審查後轉為未曝光 final test，按既有主題統一操作按鈕。

739 項完整後端（1 既有跳過）、型別／建置／契約／靜態及 116 項 Chromium 通過；最後審查保護及 UI 整理另完成 44 項相關後端、4 項含 axe 的桌面／390px 回歸。Windows CI fixture 時間修正為 `7ed76e9`，本項包含其格式同步。見 [操作與中斷恢復](../training/workspace.md)、[有限實機驗收](../validation/training-workspace-20261025.md#t06-control)。

<a id="t06"></a>

- [x] **T06 · 本機訓練執行介面**
  - [x] 驗收 T06-01：沿用 T03 的凍結設定、獨立環境與單次啟動，提供明確建立／開始／停止／新 UUID 續訓及原 run 查回。
  - [x] 驗收 T06-02：顯示狀態、資源釋放、環境／資料／產物來源及失敗；確認原生 GPU 協調與容器限制，以自製技術資料驗證，不自動訓練作者圖。

## 2026-10-25 · Windows CI 啟動測試時間修正

T05 的 Windows CI 在既有 delayed readiness 案例失敗；該案例僅有 1 秒重試預算，受 hosted runner 的 PowerShell 冷啟動／JIT 開銷影響。成功／瀏覽器錯誤案例改給 5 秒，持續不可用與無前端案例仍驗證 1 秒截止；仍核對只開啟一次及未就緒不開啟。失敗斷言納入 stdout，保留後續診斷資訊；正式啟動器及其 60 秒預設不變。本機兩項 Windows 啟動回歸通過。

## 2026-10-25 · T05 訓練圖片與標註審查網頁

使用者確認新增 T05 → T06。訓練工作區沿用 T02 清單與出口，提供逐張原圖預覽、caption／來源／角色審查、不可變修訂與下載、409 保留編輯、來源重驗及 train-only 封存。保留圖不能轉 train、曝光不可降級；最終評估圖不提供預覽，避免提前曝光。匯入／出口以原 UUID 查回，失敗不覆寫或自動重做；Q07 增加審查 hash 與已完成出口檔案關聯檢查。

隔離本機平台匯入兩份既有作者清單，22 個原檔 hash 不變，20／30 個缺項保持待審查；只有自製色塊完成審查與出口，沒有訓練或作者品質認列。730 項完整後端（1 既有跳過）、18 項最終審查／備份回歸、建置／契約／靜態檢查通過；完整 Chromium 113 項通過，另一項受並行輸出目錄清理影響，改用獨立目錄後與兩個新增含 axe 的案例共三項重跑通過。操作與證據見 [訓練工作區](../training/workspace.md)、[T05 驗收](../validation/training-workspace-20261025.md#t05-review)。

<a id="t05"></a>

- [x] **T05 · 訓練圖片與標註審查介面**
  - [x] 驗收 T05-01：沿用 T02 清單、圖片身分與 R02 分割，提供原圖預覽、標註／來源／角色審查、不可變版本及修訂衝突保護。
  - [x] 驗收 T05-02：重驗來源、呈現缺項與補圖提醒；只匯出已審查 train 圖並保留原 UUID／失敗，不自動批准或開始訓練。

## 2026-10-25 · D02 選用 Docker 本機平台與持久化驗收

D01 已先以 `bd82a59` commit／push，再加入固定基底的多階段映像、非 root／唯讀平台、loopback Compose 與獨立 DATA／協調鎖卷。容器入口只適配明確 bridge peer，保留 Host／Origin 與原生入口的存取邊界；系統頁分開容器可見資訊與 Windows 引擎，原生安裝檢查明確標示需在 Windows 執行。

Windows Docker Desktop／WSL2 與 RTX 3060 完成實際 CUDA sample、選用 GPU observer、連原生 ComfyUI 生成一件固定案例，保存精確 seed／workflow／模型資訊。容器重建、使用中備份拒絕、停機備份／verify、新卷還原及引擎離線原作品查閱皆通過；正式 DATA／作者圖未使用。722 項後端（1 既有跳過）、型別／建置／契約與 112 項 Chromium 通過，最後 UI 提示另定向重跑兩項及建置／靜態檢查。見 [操作與原生差異](../operations/docker.md)、[限定驗收](../validation/docker-deployment-20261025.md)。

<a id="d02"></a>

- [x] **D02 · Docker 部署評估**
  - [x] 驗收 D02-01：本機功能穩定後，驗證資料持久化、GPU 存取、主機硬體資訊來源及 ComfyUI 連線。
  - [x] 驗收 D02-02：記錄容器與宿主機差異及備份／恢復方式；Docker 不作本機使用前置需求。

  - 已驗收同機 Desktop／WSL2 平台容器；GPU 推論仍在原生引擎。沒有容器訓練、Windows DATA 跨 OS 遷移、遠端部署或跨 OS GPU 租約認列；原生 T03 訓練前須先停止容器平台。

## 2026-10-25 · D01 本機部署決策與存取保護

使用者確認維持同一台電腦使用。平台新增全域來源 IP／Host／完整 Origin 檢查，拒絕非 loopback、重複標頭、DNS rebinding 型 Host 與跨站 API 寫入；原啟動腳本停用 forwarded-header 信任。系統頁顯示本機模式，分開平台／引擎／儲存來源，失敗保留上次資料。沒有新增遠端帳號認證，本機使用者與程式仍視為可信。

718 項後端（1 既有跳過）、前端建置／契約及 108 項既有 Chromium 通過。新增兩項桌面／390px 案例最初誤把 mock-engine.invalid 預期為本機引擎，修正測試後兩項定向重跑通過；七項邊界測試及真正 loopback HTTP 隔離驗收通過。正式 DATA／GPU 工作未變更。操作與限制見 [部署說明](../operations/setup-and-operations.md#local-access)、[驗收](../validation/local-deployment-20261025.md)。

<a id="d01"></a>

- [x] **D01 · 遠端 GPU／區網存取決策與連線保護**
  - [x] 驗收 D01-01：確認是否需要獨立 GPU 主機或區網存取；目前本機執行決策與此後續需求分開記錄。
  - [x] 驗收 D01-02：若開放存取，先驗證身分／連線保護及主機角色、硬體與儲存資訊來源。

  - D01-01：本輪使用者已明確選擇本機；D01-02 的遠端身分驗證條件未啟用，不宣稱通過遠端驗證。本機邊界及角色來源已實測，未來區網需求須另開規劃。

## 2026-10-25 · ROADMAP 已完成項目移入變更紀錄

ROADMAP 只保留 18 個未完成主項與 28 個待驗收子項；完整已完成敘述、驗收連結與圖片提醒移至 [歸檔](#roadmap-completed-20261025)。保留 V01 實機觸控待辦，僅移出已完成的 V01-01；修正原摘要表仍把 T03／T04 計為待辦的舊數字。項目狀態及既有品質限制不變，相關內部連結改指歸檔。

## 2026-10-25 · T04 訓練產物回登與固定評估

T03 已先以 `db7ab91` commit／push，再接入完整產物及最終狀態核對、不可覆寫安裝、來源 sidecar／SHA 與現有 LoRA 模型庫 API 回登。保留基底、資料／trigger、完整訓練設定、環境／trainer／續訓來源與權重識別，技術產物明確標示，不自動認列品質或產物條款。

建立三題材、兩個精確 seed、空 LoRA 基準／UNet 候選的 12 格比較，沿用六份原生方案與既有作品比較；封存來源 prompt／hash、先核對模型登記並提供人工審查模板。建立與保存方案不生成，保留原 request_id 查回；作者 caption／來源／角色審查與獨立最終保留圖提醒仍在文件。

T03 幾何技術 LoRA 在 RTX 3060 原生載入成功，候選有 UNet 722 patches、CLIP 0 patches；只生成兩件 512／4 steps 基準／候選，保存、精確 seed、完整設定與權重快照還原通過。暫停閒置引擎後，兩組原紀錄 GET 查回也通過且沒有重送，原引擎已恢復。使用隔離平台 DATA，作者圖未訓練、12 件畫風品質比較未執行。

最終 711 項後端（1 項既有跳過）、18 項產物／run 定向重跑與靜態檢查通過；前端程式未變更，沿用 T03 同次已通過的建置／契約及 108 Chromium。ROADMAP T04 流程完成，剩餘 18 主項／28 子項。見 [回登與比較操作](../training/artifacts.md)、[技術驗收與限制](../validation/training-artifacts-20261025.md)。

## 2026-10-25 · T03 獨立 SDXL 訓練環境與資源協調

固定 sd-scripts、Windows／Python 3.12／CUDA 13 的獨立訓練環境與離線 tokenizer，提供本機 CLI 的設定／資料／模型封存、明確啟動、停止及新 UUID 完整狀態續訓。訓練與本機生成共享跨程序 OS 租約；既有 UUID 查回先行，新 prompt 衝突拒絕且不自動重送，遠端引擎分開處理。

只用自製 512 幾何圖片進行 RTX 3060 技術驗收：在線引擎拒絕、保存後停止、資源釋放、從 step 1 完整恢復至 step 3。發現並保留上游續訓重設步數的失敗結果，整合層明確計算剩餘更新並核對最終 state；不修改固定上游 checkout。PyTorch 配置峰值約 5.2 GiB、程序 RAM 峰值約 20.9 GiB，不推論為 1024／RTX 4080／畫風品質需求。驗收後原 ComfyUI 恢復；作者圖片未訓練，仍需 T02 審查及最終保留集。

701 項後端（1 項既有跳過）、前端建置／契約與 108 項 Chromium 回歸通過；最終 19 項訓練／互斥測試另重跑。ROADMAP T03 完成，剩餘 19 主項／29 子項；T04 待 T03 commit、push 後才實作。操作及實測見 [訓練 runtime](../training/runtime.md)、[驗收與量測](../validation/training-runtime-20261025.md)。

## 2026-10-24 · 系統資訊目錄卡片與開啟資料夾

目錄與磁碟容量改為摘要、使用率與精簡目錄列，支援長路徑及窄視窗；每列新增資料夾圖示，可從 Windows 本機平台頁面開啟對應檔案總管目錄。未建立目錄停用按鈕，更新失敗保留舊快照；後端只開啟清單中的既有本機目錄，驗證來源與實際位置，不接受任意開啟路徑或自動建立目錄。操作及契約見 [目錄與磁碟容量](../development/architecture.md#storage-capacity)。

31 項相關後端與 6 項瀏覽器／系統頁無障礙回歸、建置及靜態檢查通過；另在隔離平台由瀏覽器實際點擊，Windows 接受開啟要求。舊平台程序會提示重新啟動，測試版面與實機範圍見 [驗收紀錄](../validation/storage-overview-20261024.md)。

## 2026-10-24 · Windows 雙啟動批次修正與自動開頁

修正 `start-all.bat` 的 UTF-8 中文內容在真實 cmd.exe 被截斷，導致兩個啟動指令未執行的問題。批次訊息改為 ASCII、Git 固定 CRLF；PowerShell 加入 `-NoExit`，保留啟動錯誤供查看。真實批次入口在繁中／UTF-8 字碼頁、含空白路徑及缺少 PowerShell 分支通過回歸；平台與 ComfyUI 腳本也分別啟動並以 HTTP 驗證成功。操作與排錯見 [雙啟動捷徑](../operations/setup-and-operations.md#雙啟動捷徑與錯誤視窗)。

雙啟動後等待平台健康檢查及首頁成功回應，再以預設瀏覽器開啟 `http://127.0.0.1:8000/`；約 60 秒未就緒或開頁失敗保留英文提示。新增延遲就緒、平台失敗、前端未就緒及開頁失敗的回歸，不等待 ComfyUI 載入。

## 2026-10-23 · GitHub Actions 暫存路徑別名回歸

修正 R02／T02 新增測試以未解析的 Windows TEMP 路徑比較既有長路徑輸出的問題；近期 CI 兩個失敗已在本機真實 8.3 別名環境重現。兩個預期值使用完整實體路徑，並加入既有短路徑子程序回歸；產品目錄與越界防護不變。15 項相關測試與格式／靜態檢查通過，詳見 [失敗來源與重跑方式](../validation/windows-ci.md#windows-temp-alias-20261023)。

## 2026-10-23 · R03 Fooocus 專用修補與有限品質比較

R01 已先以 `855714d` commit／push，再接入獨立 Fooocus SDXL v3 模板與修補模型選項。固定 head／v2.6 patch、Acly 節點及 Animagine 4.0 Opt，限制 denoise 1、無 LoRA；保存專用模型來源與三份輸入、精確 seed、原 UUID 恢復及完整設定還原。一般 v1／v2 保留，專用參數不進一般草稿／交換／比較格式。

兩張動漫生成素材各比較 A0／A16／B16 與一般 v2 A16，共八件 RTX3060 結果。遮罩外像素差皆 0，引擎停止後八組僅 GET／hash 核對及 DATA 健全性通過。Fooocus 有矩形色塊、色偏、花紋／物件提示不符，未優於一般 v2，因此標示實驗選項並保持一般修補預設。第一次新版 COMBO 介面檢查失敗保留原紀錄，修正後使用新 UUID；沒有自動重送。

新增六項後端及兩項桌面／390px 瀏覽器回歸；675 後端（1 既有跳過）、建置／契約與 103 Chromium 通過；最終兩項預覽／原設定還原另重跑通過。見 [操作與限制](../features/fooocus-inpainting.md)、[逐圖證據](../validation/fooocus-inpainting-20261023.md)。ROADMAP 剩餘 20 主項／31 子項，T03／T04 仍另排，沒有啟動訓練。

## 2026-10-23 · R01 SDXL 姿勢／相對深度

依上游選型接入固定 controlnet_aux、DWPose／Depth Anything V2 Small 與兩種匹配 SDXL ControlNet，新增專用 v3 提交、結構類型選項、完整快照／精確還原、同次條件圖明確匯入與離線下載。保留 Canny v1／v2 及原 UUID 恢復，條件圖不匯入作品；完整備份／健全性核對涵蓋新目錄。

兩種 Animagine／RTX3060 固定案例均完成唯一生成、條件圖、唯一作品與重建平台後 GET 核對。人工保留骨架缺漏、姿勢偏離、衣著／背景變化與深度構圖分界，沒有訓練或角色一致性保證。669 後端測試（1 既有跳過）、前端建置／契約與 101 Chromium 通過；另有四項桌面／390px 遺失回應恢復測試，以及15項新流程／備份回歸。操作、固定來源與完整證據見 [R01](../features/structure-reference.md)。ROADMAP 剩餘 21 主項／33 子項，下一項 R03。

## 2026-10-23 · T02 資料契約與訓練工具介面

新增 v1 訓練清單／JSON Schema 與 CPU CLI：來源唯讀盤點、原作分組／固定分割／曝光、逐張 caption／來源用途／角色審查、版本 hash、只匯出 train 的不可覆寫資料包與獨立核對。固定 sd-scripts 候選資料 TOML，明確保留 tokenizer、獨立環境、VRAM、實際訓練及新 LoRA 載入待 T03／T04 實測；沒有安裝 trainer、啟動訓練或生成。

既有 22 檔／20 不同內容／19 群組各建畫風與角色清單，10 張候選、6 張開發評估、6 張排除。caption／來源用途及角色身分仍待審查，真實資料出口正確拒絕；三張合成圖片的 train-only 出口與核對通過。新增 33 測試，完整格式／靜態、663 後端（1 跳過）、Vue 建置／契約與 97 Chromium 通過；原圖與正式 DATA 八檔 hash 不變。

README／索引／圖片備註與 ROADMAP 同步，T02 及其子項完成，剩餘 22 主項／35 子項。需要圖片時的審查／補齊提醒已記錄；後續依指定順序 R01 → R03，T03／T04 另排。見 [契約與 CLI](../training/dataset-contract.md)、[官方工具介面](../training/tool-interface-research.md)、[T02 驗收](../validation/training-dataset-20261023.md)。

## 2026-10-23 · T01 訓練需求與驗收範圍

依使用者的作者畫風／棕髮綠眼角色目標與 R02 偏差，記錄分開的 SDXL UNet LoRA 候選，固定 Animagine 基底身分、用途／排除範圍、兩路徑各 12 件未來比較與四面向人工判準。明確區分推論調整、單張參考、資料整理及實際訓練，保留現有分組／曝光紀錄與必要補圖時點；沒有啟動訓練或新增 GPU 工作。

README／索引／開發計畫與 ROADMAP 同步；文件連結、23 主項／36 子項計數、基底 manifest 與題材／seed 一致性核對通過。T01 及其子項完成，下一項 T02 在本項推送後開始，之後維持 R01 → R03；T03／T04 另排。見 [需求 v1](../training/requirements.md)、[T01 驗收](../validation/training-requirements-20261023.md)。

## 2026-10-23 · R02 單張畫風／角色參考

新增固定 SDXL Plus ViT-H adapter／編碼器及逐檔核對的節點安裝，專用工作台提供畫風／角色模式、元件登記、224 方圖前處理、嚴格預檢、原 UUID pending 與完整原設定還原。一般草稿、交換與比較方案明確拒絕專用欄位，不丟棄來源、模式或元件；格式整理以 `7eb5918`／`11f6277` 獨立提交。

使用者提供 22 檔、20 個不同內容並確認棕髮綠眼角色；本輪沒有訓練，只選一張畫風圖及一張角色圖分別作單張推論，另留 6 張評估。12 組 RTX 3060 比較保存原圖、完整來源與四面向觀察；粉髮、服裝帶入、張傘、雙人與背景弱化保留，不宣稱作者畫風或身份完全重現。

停引擎、改登記與重啟平台後 12 報告只 GET，1440px／390px 下載／精確還原與完整 630 後端（1 跳過）、Vue 建置／契約及 97 Chromium 通過；正式 DATA 八檔 hash 與 22 張原圖均不變。R02 與兩子項關閉的是接入及有限品質比較，剩餘 24 主項／37 子項。後續依使用者指定 **T01 → T02 → R01 → R03**，不自動開始 T03 訓練。見 [R02 驗收](../validation/reference-adapter-20261023.md)、[圖片用途與未訓練備註](../validation/reference-inputs-20261023.md)。

## 2026-10-23 · L01 更多畫風、順序、強度與 seed

新增固定像素畫 LoRA 來源，查出原檔在 ComfyUI 0.34.0 的 1120 個鍵未載入，四組出圖保留為格式失敗證據。新增只改 header 鍵名的固定來源轉換，原 tensor payload／原檔保留，另建有獨立版本／hash／provenance 的排他相容副本。原生工具在 Animagine 完成 14 組單／雙／三 LoRA、正反順序、兩種強度／seed 及兩題材，保存原圖和四面向觀察；沒有新增通用品質預設。

六筆多 LoRA 條件追加至歷史 registry，原三筆低對比紀錄完整保留；LCM 模糊、造型偏移、裁切及無 CLIP 張量等限制分開記錄。14 份報告停引擎／平台重啟後僅 GET 核對，正式 DATA 八檔 hash 不變；格式／靜態、615 後端（1 跳過）、Vue 建置／契約及 93 Chromium 通過。安裝器先以 `2107d14` 獨立格式整理，AST 一致且 27 項既有回歸通過（1 跳過）。L01 及兩子項完成，剩餘 25 主項／39 子項；指定作者／使用者角色品質與 M01 保留。見 [L01 驗收](../validation/style-matrix-20261023.md)。

## 2026-10-23 · R05 動漫基準與提示詞比較

新增獨立動漫 v1 三案例、UI／API 測試集選取、正／反向完整提示詞比較與單組驗收 CLI；保留通用 v1 bytes／hash、舊方案及精確 seed，新文字軸沿 schema 2 保存模型登記快照。兩模型／三題材／兩 seed 與品質標籤完成 14 件文字生成，兩種自產素材各比較 denoise 0.3／0.6 共 4 件，保存原圖、完整設定／版本／hash 及四面向觀察。

雙人、開書、裁切、跨場景身份變動及高 denoise 臉／手扭曲均保留，不建立全面品質推薦；指定作者／使用者角色品質仍待圖片。18 份報告停引擎及平台重啟後僅 GET 核對，正式 DATA 八檔 hash 不變。格式／靜態、605 項後端（1 既有跳過）、Vue 建置／契約與 91 項 Chromium 通過。R05 關閉範圍為本輪有限比較與限制紀錄，剩餘 26 主項／41 子項；見 [R05 驗收](../validation/anime-baseline-20261023.md)。

## 2026-10-23 · R04 Pony Canny v2 與其他 LoRA 實機驗收

RTX 3060 完成無 LoRA、IKEA、LCM、LCM → IKEA 與反向五個獨立 UUID，固定原素材、控制權重、seed 及各組取樣條件；全檔驗證權重，保存同次原邊緣、唯一作品、完整 workflow 與有序版本／強度。新增單次驗收 CLI、可重跑來源 PNG 及精簡證據 JSON，已有報告拒絕重跑，離線驗證僅 GET。

五組整合／保存還原通過，材質與畫風仍有中空、平面線框等偏差，不建立品質預設。1440px／390px 實際下載與還原、引擎離線／改登記／平台重啟核對通過，生成總數仍為五；正式 DATA 八檔 hash 不變。本機完整品質入口通過格式／靜態、599 項後端（1 項既有權限跳過）、Vue 建置／四組契約及 89 項瀏覽器。R04 與兩子項完成，剩餘 27 主項／43 子項；M01 與 V01-02 保留。來源、量測、人工觀察與重跑見 [R04 驗收](../validation/pony-canny-v2-20261023.md)。


## 2026-10-23 · R06 模型與取樣參數比較軸

新增 checkpoint、sampler_name、scheduler 三軸，涵蓋文生圖及單張圖生圖；單一變因最多 8 組、逐組手動載入與生成。schema 2 保存模型登記來源／版本／hash 與完整基準，交易內核對模型身分，變更登記須建立新方案；原 UUID 恢復不重送。原 schema 1、精確 seed、有序 LoRA 及圖片輸入保留，未知不補成已驗證。

9 項新增後端整合及 1440px／390px 瀏覽器驗收涵蓋保存、實際下載／檔案匯入、載入、一次明確生成及任務／作品／報告追溯；另修正 schema 2 跨 Python／瀏覽器整數浮點表示的 hash 一致性。相關模組先以 `ab41b8a` 獨立格式提交。R06 與兩子項完成，剩餘 28 主項／45 子項；能力邊界與證據見 [R06 驗收](../validation/extended-comparisons-20261023.md)。


## 2026-10-23 · R07 專用格式評估與資料遺失保護

完成局部編輯／羽化／Canny v1、v2 的專用草稿、設定交換與比較方案評估，新增唯讀版本別能力 API 及工作台支援說明。決策維持三項操作未支援，須完整保存雙輸入、羽化／控制參數、來源及版本後才能啟用；完整原設定載入與 workflow 下載保留，未借用一般 schema 丟棄資訊。

修正一般草稿曾回傳 201 卻默默捨棄遮罩參數的問題：POST／PUT、一般交換與比較明確拒絕專用設定，不部分寫入；保留既有回讀／複製生成 body 的有限封套相容，封套不選擇草稿或任務 UUID。新增 5 項後端整合及 5 項瀏覽器案例，四版本原設定、完整 workflow 與精確 seed 保留。core_api／settings_transfer／experiment_plans 先以 `80abccc` 獨立格式提交，Python AST 與 23 項既有回歸一致。R07 與兩子項完成，剩餘 29 主項／47 子項；M01 授權適用仍待釐清，V01-02 實機觸控保留。方案、拒絕與驗收範圍見 [R07 文件](../development/specialized-workflow-formats.md)。

完整品質入口通過格式／靜態、585 項後端（1 項既有權限跳過）、Vue 建置／四組契約及 87 項瀏覽器；檢視兩工作台 1440px／390px 截圖可讀。未新增 GPU 生成或實體觸控驗收。

<a id="m01-initial-source-audit"></a>

## 2026-10-23 · M01 固定權重的授權來源查核

補齊 Pony manifest 的固定模型卡、39 bytes／SHA256、發布檔案清單、標準完整條文與參考 hash、現有 workflow 依賴及未提供的上游元件版本。查出相同權重 SHA256 的 Civitai 發布頁列出修改版 Fair AI Public License 1.0-SD 與變現推論限制，與固定 Hugging Face 的 OpenRAIL-M 標記不同；`terms_verified=false`，不替發布者解決適用條款，也不改舊 provenance／作品快照。

69 項既有安裝、模型登記／預設與生成驗收回歸通過（1 項既有權限跳過）；未下載／重寫權重或生成。查核結果、完整官方參考與限制見 [M01 文件](../models/pony-v6-xl-license.md)。來源差異及依賴授權鏈未核實，M01 與 M01-01 保持未完成，未完成數維持 30 主項／49 子項。

## 2026-10-23 · E05 連續資源取樣與峰值歸屬評估

新任務開始提交後，由平台背景查詢凍結的原引擎 `/system_stats`，每輪至少 2 秒、最多 16 項／每項 1 小時或 1800 次，保留最近 120 個時間點及全期觀察最高值。journal 不改 job revision，終態交易凍結、延遲回應丟棄，作品與離線閱讀沿用；舊資料不回填。裝置 total−free 含引擎可回收快取語意，與 nvidia-smi 整卡用量不同，任務專用峰值固定未知。

RTX 3060／Animagine 實際一個 UUID 取得 22 次成功觀察；保存作品、停引擎後凍結及 1440px／390px UI 核對通過。新增 6 項後端及 2 項瀏覽器回歸，另調整診斷唯讀斷言，區分獨立取樣投影；多筆取樣使用 group 避免重複地標。完整品質入口通過格式／靜態、580 項後端（1 項既有權限跳過）、Vue 建置／四組契約及 82 項瀏覽器。量測模組先以 `55e2cb2` 獨立格式提交，AST／Vue／TypeScript 語意一致。E05 及兩子項完成，剩餘 30 主項／49 子項；實際數值、重跑與限制見 [E05 驗收](../validation/resource-sampling-20261023.md)。

## 2026-10-23 · V06 全站視覺與無障礙補驗

新增 21 項瀏覽器回歸，逐頁覆蓋六主頁／四流程的九個入口在 1440px／390px 的標籤、鍵盤、焦點、對比、非顏色狀態與展開內容；另驗證硬體／離線／舊資料、四類模型編輯、作品收藏與對話框、素材空白／讀取／錯誤、診斷 JSON 及圖生圖／遮罩。鎖定 axe Playwright 4.14.0，保存 violations 與 incomplete、逐頁截圖與漸層端點對比；不以零自動錯誤宣稱完整 WCAG 認證或實體讀屏通過。

修正側欄／GPU 標記／畫布說明文字對比、收藏 0／1 的 ARIA 值、Checkpoint 標題層級、窄版品牌名稱、素材分頁語意及 FLUX 表格／診斷預覽焦點。CreationStudio／theme 先以 `6b17b17` 獨立格式提交並核對編譯語意，再加入修正與明確品質 scope。完整品質入口通過格式／靜態、574 項後端（1 項既有權限跳過）、Vue 建置／四組契約及 80 項瀏覽器。瀏覽器總預算調為八分鐘，單案 45 秒與零重試維持；V06 與兩子項完成，剩餘 31 主項／51 子項。V01-02 實機觸控保留，未生成圖片或修改正式資料；逐頁矩陣、證據與限制見 [V06 驗收](../validation/ui-accessibility-20261023.md)。

## 2026-10-23 · V05 創作設定下載、匯入與窄視窗補驗

新增十二項 1440px／390px 瀏覽器回歸，實際下載 checkpoint、圖生圖、FLUX 與作品來源設定，保存檔案並比對 API 原 bytes／檔名、精確 seed 及 workflow 大整數字串；檔案選擇器與真正剪貼簿貼上皆先預覽、可取消，明確套用及保存才建立新草稿，原草稿不變。另覆蓋過期驗證、保存中停用、跨流程／非法文件及原引擎／素材提示。

修正過大新檔失敗後仍留下舊候選、File.text 非嚴格 UTF-8 解碼，以及讀取中的操作／過期回覆保護。元件先以 `36f4e99` 獨立格式提交並核對 script／模板／CSS 語意，再加入修正及明確品質 scope；示範作品 fixture 改用完整正式 workflow builder。格式／靜態、574 項後端（1 項既有權限跳過）、Vue 建置／四組契約與 59 項瀏覽器通過，沒有新 GPU 推論或正式資料變更。V05 與兩子項完成，剩餘 32 主項／53 子項；證據與限制見 [V05 驗收](../validation/settings-transfer-20261023.md)。

## 2026-10-23 · V04 比較與量測介面補驗

新增八項 1440px／390px 瀏覽器回歸，核對正反 8 步多 LoRA 歷史條件與品質限制、指定 LoRA model／CLIP 強度軸及錯誤、兩個 checkpoint 的固定四案例逐組載入，以及任務／作品的原量測來源、零與未知值。隔離 fixture 使用固定 manifest 登記與合成圖片，驗收後還原登記及移除本組紀錄，避免影響其他回歸。

另從既有 GPU 報告建立唯讀離線副本，核對 11 件原作品、兩種寬度共八次四案例跨模型並排與 22 次原設定還原；原資料庫／原圖／workflow 不變，真實量測 UI 顯示平台 27.311／引擎 26.029 秒，舊紀錄保持未知。未新增生成、品質預設或產品 API，未回填舊方案關聯。完整品質入口通過格式／靜態、574 項後端（1 項既有權限跳過）、Vue 建置／四組契約與 47 項瀏覽器。V04 及四子項完成，剩餘 33 主項／55 子項；證據及限制見 [V04 驗收](../validation/comparison-measurements-20261023.md)。

## 2026-10-23 · V03 作品整理、並排與人工評分窄視窗補驗

新增五項 390 × 844 瀏覽器回歸，實際操作作品庫的搜尋／收藏／筆記／封存還原、未保存保護、雙分頁筆記與評分 409、明確重新讀取、保存中與 503 不重送。原圖並排核對完整 PNG／workflow bytes、相鄰最大 64 位 seed、參數差異及有序 LoRA／強度，涵蓋四件選取上限、跨篩選保留及清空。

修正無結果篩選誤提示先生成、預覽保存按鈕在清單讀取期間可點卻無回應，以及比較區缺少鍵盤焦點；兩個 Vue 模組先以 `940dab1` 獨立格式提交，再加入修正與明確品質 scope。完整品質入口通過格式／靜態、574 項後端（1 項既有權限跳過）、Vue 建置／四組契約及 39 項瀏覽器。臨時合成作品不提供 GPU／觸控或影像品質結論；V03 及兩子項完成，剩餘 34 主項／59 子項，V01 實機觸控仍保留。重跑及證據見 [V03 驗收](../validation/artwork-library-20261023.md)。

## 2026-10-23 · V02 v1／v2 原提交恢復瀏覽器補驗

加入 v1／v2 × 1440px／390px × 引擎回覆遺失／平台異常 JSON 的 8 項真實瀏覽器案例，以及未知版本保護；核對重新載入後原 pending、UUID／端點／body bytes、精確 seed、雙素材與原羽化輸入。原 v1 不被新表單升為 v2，v2 保留原半徑；手動恢復只返回原 UUID 帳本，引擎仍僅一次提交且不重傳圖片。

修正成功 JSON 或明確錯誤含其他任務 ID 時誤清除 pending；六種生成端點均加入缺失／其他 id、異常 JSON 與錯誤 job_id 契約。fixture 先以 `98b8964` 獨立格式提交並比對 AST，再加入精確節點、multipart 回執及有界呼叫紀錄。574 項後端（1 項既有權限跳過）、建置／四組前端契約與 34 項瀏覽器通過；原請求、任務 JSON、呼叫／輸入雜湊與畫面見 [V02 驗收](../validation/inpaint-recovery-20261023.md)。V02 完成，剩餘 35 主項／61 子項，V01 實機觸控仍待驗收。

## 2026-10-23 · V01 遮罩瀏覽器補驗與筆畫保留

修正同素材清單重讀／切頁返回清空未保存畫布、取消更換原圖／遮罩後選單值未復原，以及非 PNG 冒充遮罩被載入。指標停用、取消與工具操作會結束筆畫，限制主指標；狀態區分未選原圖、載入與保存。格式整理先獨立提交 `875496e`，再加入操作修正與 6 項瀏覽器回歸。

1440px／390px 完成筆刷、擦除、反相、PNG 選檔／保存與未保存保護；保存後從素材 API 解碼及重新整理後重選的 RGBA 雜湊一致。574 項後端（1 項既有權限跳過）、建置／四組前端契約與 25 項瀏覽器回歸通過。使用者確認目前沒有實體觸控裝置；模擬第二指／取消不能視為實機通過，僅關閉 V01-01，V01-02 與主項保留。證據見 [V01 驗收](../validation/mask-editor-20261023.md)，剩餘 36 主項／63 子項。

## 2026-10-23 · Q10 高風險流程格式、靜態檢查與維護規則

Ruff／Prettier／CSS-tree 精確鎖版，16 檔明確 scope 的格式／少量靜態檢查接入 Q06 與 CI；runtime 安裝與品質 dev lock 分開。格式整理獨立提交 `c465726`，Python AST、TypeScript／Vue 編譯結果及 CSS 內容相同，第二次格式零差異；未全庫格式化。靜態錯誤探針與五階段 fail-fast 通過，npm ci／pip check 通過，npm audit 為 0。

後續重構以具名函式區分凍結保存、原版本端點、確認清除、既有請求核對與活躍提交保護。四流程實際元件驗證保存失敗不 POST、處理中不重送、未知回覆保留原 UUID／精確 seed、已修改／blocked 表單不影響恢復、明確 409 才清除；各 workflow 驗證與公開資料格式不變。完整品質入口 574 項後端（1 項既有權限跳過）、建置／四組契約與 19 項瀏覽器通過。規則、操作邊界與證據見 [維護指南](../development/quality-checks.md#static-checks)、[Q10 驗收](../validation/maintenance-20261023.md)。Q01–Q10 完成，剩餘 36 主項／64 子項。

## 2026-10-23 · Q07 備份檔案上限邊界

收尾檢視修正 manifest 額外占用驗證檔案數的邊界，並在建立目的地前檢查 DATA／外置 DB／證據的總檔案數。以縮小上限的隔離測試驗證剛好達上限仍能備份→驗證→還原，加入證據超量則拒絕且不建立目的地；9 項備份回歸通過。

## 2026-10-23 · Q09 請求／任務追蹤與可預覽診斷

加入每 app 的限量記憶體診斷，串聯平台 request ID、原 job UUID、流程、API／引擎階段、耗時與固定錯誤分類。恢復原提交與新增提交分開，過期觀察記錄被拒絕的狀態及保留終態；作品讀取／筆記衝突亦關聯原任務。狀態分開呈現平台、資料與引擎，沿用原 health 契約。

設定頁提供 UUID 篩選、唯讀狀態檢查、預覽後下載相同 JSON。最多 500 筆／256 KiB／24 小時，重啟清空，預設排除提示詞、圖片、完整 workflow、憑證、模型名及個人路徑。573 項後端（1 項既有權限跳過）、前端建置／四組契約與 19 項瀏覽器通過，後續 28 項針對追蹤／作品關聯的回歸亦通過。離線、遺失回應、409、提交後磁碟錯誤、過期觀察、隱私／保留與 1440px／390px 下載驗證見 [診斷說明](../operations/diagnostics.md)。剩餘 37 主項／66 子項。

## 2026-10-23 · Q08 網址導覽、首次使用與能力層級

頁面、四種流程及作品匯入任務使用可還原 hash URL；返回／前進、錯誤網址、焦點、目前導覽與作品筆記取消離頁一致。保留 KeepAlive 與 Q05 保護，開啟網址不自動提交。新增連線→選模型→創作指引，生成區區分處理中、缺條件、表單預檢可提交及原提交待確認，實機／未知能力另行明示。

566 項後端（1 項既有權限跳過）、前端建置／四組契約與 17 項隔離瀏覽器回歸通過；1440px／390px 完成模擬生成、原任務匯入與引擎離線預覽。檢視兩種寬度截圖，未拆包或宣稱 V06 全站驗收，大小比較與操作見 [導覽說明](../development/frontend-api.md#navigation)。剩餘 38 主項／68 子項。

## 2026-10-23 · Q07 Windows CLI 編碼相容

遠端 Windows CI 的非 Unicode 終端無法輸出中文錯誤，改以標準 JSON Unicode escape 輸出；JSON 解碼後內容不變。子程序回歸強制 ASCII stdout，驗證忙碌拒絕及完整 check→backup→verify→restore 都能輸出有效 JSON。修正不改備份格式或資料內容。

## 2026-10-23 · Q07 完整停機備份與離線還原

加入唯讀 check、backup、verify、restore 與明確指定 DATA 啟動入口。全 DATA、外置 DB 與選定證據使用逐檔 SHA256 manifest；程序鎖、SQLite 排他交易與複製前後盤點拒絕不一致快照。只寫入新目錄，失敗保留 incomplete，既有資料不覆寫、不修復、不重新生成；權重與引擎資料另備份。

隔離 CLI 與離線 API 還原核對任務／作品、精確 seed、來源／遮罩／羽化遮罩與 Canny 邊緣，並覆蓋忙碌、損壞／缺檔、壞紀錄、路徑穿越、空間不足與中途來源變動。完整品質入口：566 項後端（1 項既有權限跳過）、前端建置／四組契約、9 項瀏覽器通過。操作、切換及限制見 [完整備份工具](../operations/data-backup.md)。剩餘 39 主項／70 子項。

## 2026-10-22 · Q04 摘要分頁、跨頁比較與資料成長基準

作品、任務及素材提供預設 40／上限 100 的 library API，固定本次查詢成員、穩定排序、後端搜尋與組合篩選，詳情及比較快照按需讀取。介面支援上下頁、較早任務、跨頁比較與素材選取保留；原陣列 API 相容保留。沒有 schema／歷史 JSON 遷移，快取有限且過期明示。

同機 100／1,000／10,000 合成資料的 API／回應 bytes／Python 峰值／RSS／UI 指標通過預算；10,000 作品首批約 565 ms、19.3 KB、Python 峰值 1.6 MB，後續約 21 ms，UI 可搜尋約 1.8 秒；舊 UI 首卡等待逾時如實保留。完整品質入口、558 項後端（1 項既有權限跳過）、9 項瀏覽器及新增的分頁／舊 JSON 不變回歸通過，量測限制與回退見 [說明](../development/list-pagination.md)。剩餘 40 主項／72 子項。

## 2026-10-22 · Q06 Windows CI 長／短路徑相容

遠端 runner 的 8.3 TEMP 別名使三個路徑斷言與一個故障注入比較未命中。以子程序短路徑重現四項失敗，正規化測試預期／注入目標後，42 項相關測試通過；新增別名回歸，不放寬產品目錄邊界。此修正獨立於 Q04，見 [診斷與證據](../validation/windows-ci.md#windows-temp-alias-20261022)。

## 2026-10-22 · Q06 可重跑品質入口與瀏覽器 CI

加入 fail-fast 品質入口，串接後端、前端建置／四組契約及 8 項 Playwright 瀏覽器回歸。fixture 使用全新臨時資料與 MockTransport，涵蓋原請求恢復、409、真實 workflow 下載、鍵盤焦點與 390px 操作；CI 以 lock 安裝並保存失敗畫面／錄影／trace。全新隔離 venv 與 npm ci 的完整驗證通過（後端 550 項，1 項既有權限跳過）；失敗注入確認非零退出及證據。相容修補 Vite／source-map-js 後 npm audit 為 0；TestClient 棄用與故障注入警告明示保留，不宣稱 GPU／全站 UI 驗收完成。詳見 [品質指南](../development/quality-checks.md)。剩餘 41 主項／74 子項。

## 2026-10-22 · Q05 四工作台未保存內容保護

共用離頁監聽與保存狀態提示，涵蓋 KeepAlive 隱藏表單、草稿保存中與筆刷／遮罩保存；FLUX 載入原設定保持未保存狀態。未提供新的專用草稿格式，生成不會清除 dirty，離開也不提交任務。前端建置、四組檢查及隔離 Chrome 四流程驗證通過，模擬引擎生成呼叫為 0；行動瀏覽器限制與操作證據見 [說明](../development/frontend-api.md#unsaved-changes)。剩餘 42 主項／76 子項。

## 2026-10-22 · Q03 前端 HTTP 契約與可取消載入

App、四工作台、作品庫與 GenerationPanel 採用共用 HTTP／ApiError，解析字串、結構化與欄位陣列錯誤；HTML／異常 JSON、連線與取消分開處理。共用 request scope 統一取代／離頁／卸載失效；設定與方案交換使用原文字路徑，原始 workflow／圖片／報告 bytes 驗證保留。

submitOnce 僅執行一次凍結請求；只有可確認回覆才清除 pending，傳輸失敗／異常回覆保留原 UUID／body／端點。check:api 直接執行實際 Vue SFC setup／KeepAlive、四流程 GenerationPanel、作品 409 筆記保留，以及六種新舊端點／seed／LoRA／不重試檢查。型別／建置、check:api 與既有三組檢查通過；隔離真實瀏覽器的 422、四流程切換與未知生成狀態通過，模擬引擎提交一次，服務已停止。未重新進行 GPU 出圖或全站無障礙驗收。Q03 及兩子項完成，剩餘 43 主項／78 子項；詳見 [契約與驗證](../development/frontend-api.md)。

## 2026-10-22 · Q02 明確配置與應用程式工廠

新增 create_app 與每 app 的 AppContext，將目錄／SQLite 初始化移至 lifespan；主入口保留 backend.main:app。純請求型別移至 schemas，核心端點移至 core_api，其餘功能逐個以 context 組裝，不再傳入整個 main 模組。引擎 HTTP 可注入，現有 timeout／來源綁定與重送保護保留。

既有 API 測試改用工廠與自身臨時資料／context，不再 patch main 全域路徑。新增雙 app 同時運作、匯入不建立資料、重開舊資料不改寫測試；548 項後端回歸（547 通過、1 項既有 symlink 權限跳過）、編譯與文件連結檢查通過。無 schema／資料遷移，配置及回退見 [說明](../development/architecture.md#application-factory)。Q02 及兩子項完成，剩餘 44 主項／80 子項。

## 2026-10-22 · Q01 文件入口與現況一致性

README 收斂為安裝、首次生成、現有功能／限制與日常操作入口；新增操作指南、文件索引、架構／任務狀態／資料流說明。整理前 README 全文保存於 [歷史快照](#readme-before-q01)，僅調整相對連結並明示舊限制不是現況，歷史測試與硬體證據沒有刪除。

依當前腳本／端點核對啟動、固定來源、離線、備份與恢復說明；5 份入口／歷史文件共 130 個本地連結及錨點有效，固定 Animagine 唯讀預檢通過。沒有重新安裝全部依賴或產生 GPU 任務；ComfyUI 非完整 lock 與硬體條件明確記錄。Q01 及兩子項完成，剩餘 45 主項／82 子項。

## 2026-10-22 · 歸檔後新增：E01 執行裝置回報與提交保護

在 ComfyUI 程序內加入專案維護的唯讀裝置回報，以目前設定的裝置選取與明確的後端可用性結果為依據；nonce、版本、來源與格式不符時保持未知。標準／直接 workflow、圖生圖、局部編輯 v1／v2、Canny v1／v2 與 FLUX 在新任務取得明確不可用證據時，於上傳／提交前保存失敗，原 UUID 不重探測或重送。CPU 模式、草稿保存、離線作品與 CPU 預覽保留可用；系統資訊及任務／作品快照顯示回報來源。

545 項後端測試（544 通過、1 項既有 symlink 權限跳過）、前端型別／建置與三組邏輯檢查通過。隔離真實 ComfyUI CPU 模式、實際 aiohttp 路由故障注入、API 整合及瀏覽器三態顯示驗證完成；沒有停用或破壞真實 GPU／驅動。E01 主項及兩個驗收子項已關閉；剩餘 46 主項／84 子項。詳見 [操作說明](../development/runtime-observability.md#execution-device)與 [驗收紀錄](../validation/execution-device-20261022.md)。以下歷史歸檔維持原始時點的敘述與數量。

<a id="review-2026-10-03"></a>

## 2026-10-03 · 全體程式檢查

以下是當日檢查原紀錄；其中「後續／待實測」不表示目前仍未完成，最新狀態以現行 ROADMAP 為準。

檢查範圍：生成驗證／任務持久化、取消與進度、作品匯入、素材驗證、資源提示、磁碟統計及前端提交流程。這是程式檢查與回歸測試，不代表所有環境或模型已實測。

修正：
- 工作流程 class_type 為陣列或物件時，原集合查詢會拋出 TypeError／500；改成先確認字串，回傳 422，且不建立任務、不連接引擎。新增 API 回歸測試。
- 磁碟 used 與 free 各自合法但相加超過 total 時，原本仍會計入；改成容量未知、部分總計。補入容量異常測試。
- 瀏覽器 localStorage 寫入失敗時，不把未持久化請求放入可恢復狀態，避免下一次點擊繞過保存步驟而提交。

驗證：207 項後端測試（206 通過、1 項既有 Windows symlink 權限跳過）；前端型別與正式建置通過。仍存在上游 Starlette/httpx 棄用提示，本輪未更動已鎖定依賴。

後續優先工作：必要節點提交前檢查、常用／進階設定與顯示偏好、窄視窗操作與鍵盤可用性。即時裝置可用性不能僅憑 GPU 名稱或空 devices 推定；RTX 4080 與訓練仍待實測。

<a id="history"></a>
<a id="unchecked-index"></a>
<a id="current-open-map"></a>
<a id="acceptance-recovery"></a>
<a id="latest-snapshot"></a>

## 歷史來源與舊清單對照

早期完整清單、H001–H151 去向、原 39 個未勾選框、13 條補回驗收與逐 commit diff，固定保存在 [本輪整理前 CHANGELOG](https://github.com/Zimkjdv/Model-Atelier/blob/622d5e3a2f2d394d6a4ddd720741e7abf031db2f/CHANGELOG.md#history)。其中未勾選狀態與當時判斷維持原文，不因本輪去重而改成完成；目前尚缺的能力仍由 ROADMAP 追蹤。

該歸檔涵蓋 2026-09-06 至 2026-10-22 的 83 個提交、81 份不同清單版本；其首次來源與最新來源的閱讀快照及來源 commit 都在固定版本內。這些是歷史記錄，不是目前安裝、環境或測試指令。

<a id="readme-before-q01"></a>

### Q01 整理前 README

2026-10-22 保存的舊 README 來自 [0e20397 的原始文件](https://github.com/Zimkjdv/Model-Atelier/blob/0e20397/README.md)。本輪移除本地重複全文，固定 Git 版本仍可追溯；離線可執行 `git show 0e20397:README.md`。舊文包含已過期或相互矛盾的說明，現行入口以本專案 README 和各主題文件為準。

<a id="roadmap-completed-20261025"></a>

## 已完成 ROADMAP 的原驗收條目（2026-10-25）

依使用者要求，將已完成條目的原驗收敘述、提醒與證據移至此處；不新增驗收或改動原結論。來源為 [33512b8 的 ROADMAP](https://github.com/Zimkjdv/Model-Atelier/blob/33512b8df02d35206a3b27a90f6918a8b56b4534/ROADMAP.md)。日期與測試數均屬各次歷史紀錄；最新未完成工作見 [ROADMAP.md](../planning/roadmap.md)。

### 2026-10-22 整體檢視與改善計畫

#### 範圍、現況與判斷

本輪盤點專案檔案，重點閱讀 FastAPI 組裝／提交／任務／作品／素材儲存、Vue 主介面及四種工作台、共用生成與事件處理、樣式、啟動與驗證腳本、README、功能文件及既有路線圖。以下是原始碼與文件檢視加上自動檢查，並非每個分支的完整稽核；未執行真實瀏覽器操作、讀屏／觸控驗證、GPU 生成或大量資料效能測試。

目前架構為 Vue 工作台 → FastAPI 功能模組 → SQLite 的 `settings(key, value)` JSON 紀錄與本地圖片 → 獨立 ComfyUI。任務另以 SSE／WebSocket 傳遞進度，最終狀態仍由歷史核對。既有優點包括：原 UUID 恢復與避免重送、精確 seed、不可變來源快照、修訂衝突處理、離線作品保存，以及功能與實機證據分開記錄。這些約束應作為改善時的回歸底線，不因抽象化而放寬。

| 面向 | 已確認的現況 | 改善判斷／對應 |
| --- | --- | --- |
| 程式 | 工作台分別包裝 HTTP 與載入狀態；部分檔案將多個狀態操作壓在同一行 | 共用錯誤／取消契約與提升可讀性，保留專用流程差異；Q03、Q10 |
| 架構 | `main.py` 匯入即建立資料目錄／資料表，多個模組透過 `install(app, sys.modules[__name__])` 取得依賴 | 顯式配置與應用程式工廠可改善測試隔離；Q02，不需重寫或改成微服務 |
| 資料與效能 | jobs／artworks／assets 用 `fetchall()` 讀取 JSON；作品頁全量抓取作品與任務再篩選 | 資料量成長風險已確認，實際卡頓尚未量測；Q04 |
| 文件 | README 開頭已列收藏／筆記，後段仍寫「目前尚無作品刪除、收藏或備註」 | 同頁現況矛盾，且歷史驗收與使用說明交錯；Q01 |
| 功能可靠性 | Checkpoint 有 `beforeunload` 保護；其他三種工作台未見同等註冊，KeepAlive 只保留站內切頁狀態 | 補齊重新整理／關頁的未保存保護；Q05，實際瀏覽器行為仍待驗證 |
| UI | 已有共用配色、焦點、收合設定及四種工作流程；App 用區域狀態切頁，未與 URL 同步 | 先改善導覽與能力狀態可見性；Q08。視覺／觸控／無障礙仍依 V01–V06 補驗 |
| 維運 | 已有大量 unittest 與三組前端邏輯腳本；備份主要依文件要求整份 data 保存 | 補可重跑檢查入口、恢復演練與診斷；Q06、Q07、Q09 |

#### 本次檢查基線

- 後端：`.venv/Scripts/python.exe -m unittest discover -s backend -p 'test_*.py'`，530 項，529 通過、1 跳過（Windows symlink 權限條件）；不能推論真實 GPU 或所有 UI 已通過。
- 前端：`npm.cmd run build` 通過 Vue 型別檢查與 Vite 正式建置；`check:experiments`、`check:inpaint`、`check:control` 均通過。首次建置受沙箱父目錄存取限制失敗，提升權限重跑同一指令後通過，未改動程式修復。
- 建置輸出基線：主 JS 約 370.42 kB（gzip 118.39 kB），CSS 約 56.62 kB（gzip 10.14 kB）。這是檔案大小，不是載入時間，也不足以宣稱需要立即拆包。
- 測試顯示 Starlette TestClient 的 httpx 棄用提示；列入 Q06 評估相容版本，不直接更換鎖定依賴。本輪未查詢線上版本或進行依賴漏洞稽核。
- 整體檢視階段僅更新路線圖，Q01–Q10 全部保持未完成；後續 E01 實作另見其驗收紀錄，不將既有測試通過視為新增項目的驗收。

#### 可執行改善項

優先級為本節局部排序：高＝下一輪先處理；中＝本地穩定化階段；低＝有量測或相關維護需求時實作。工作量為相對範圍（小／中／大），不是交付日期。

<a id="q01"></a>

- [x] **Q01 · 文件現況一致性與閱讀入口**（高／小）
  - 依據：`README.md` 的「目前範圍」與後段「作品庫」對收藏／筆記支援說明矛盾，安裝、功能說明與多日期驗收交錯；既有 `CHANGELOG.md#review-2026-10-03` 是歷史檢查，不是當前全量結果。
  - 作法：README 保留快速開始、現有功能與限制、日常操作與文件索引；功能細節以各 docs 為準，歷史數據連到驗收紀錄／CHANGELOG。補一份架構及資料流說明，標示任務狀態、原引擎綁定與資料存放位置。
  - [x] 驗收 Q01-01：README 改為現行功能／限制，完整舊文保存在有明確日期及來源 commit 的歷史快照；架構資料流、操作指南及文件索引分工。
  - [x] 驗收 Q01-02：依腳本／端點核對 lock 安裝、啟動、首次生成、離線與備份步驟，130 個本地連結／錨點通過；固定模型唯讀預檢通過，來源／硬體及 ComfyUI 非完整 lock 限制已記錄。
  - 2026-10-22：本次為文件整理與命令／來源對照，未重新下載依賴／權重或宣稱新主機 GPU 驗收；現行入口見 [文件索引](../README.md)，舊 README 全文見 [歷史快照](#readme-before-q01)。

<a id="q02"></a>

- [x] **Q02 · 顯式應用程式配置與模組依賴**（中／大）
  - 依據：`backend/main.py` 在匯入時建立 DATA／DB，功能模組由 `install(app, host)` 讀取整個 main 模組；`backend/test_api.py` 等測試需 patch 全域 DB／DATA。
  - 作法：先引入可注入 data root／資料庫／引擎存取的 `create_app` 與小型 context，再逐個模組移轉；初始化放在明確啟動階段。維持既有路由與本機部署，不要求換資料庫或引入完整 ORM。
  - [x] 驗收 Q02-01：create_app 與 AppContext 明確配置資料／DB／引擎 HTTP；雙 app 同時運作隔離設定、相同 UUID 任務、素材與快取；匯入不 mkdir／connect，測試改用自身 context。
  - [x] 驗收 Q02-02：548 項回歸（547 通過、1 項既有權限跳過）；所有 install 模組移轉 context，啟動入口不變，重開 app 及舊 JSON／seed 不改寫驗證通過。
  - 2026-10-22：未改 SQLite schema、資料 key、工作流程或 HTTP 格式；回退僅切換程式版本並重啟。配置與重跑指令見 [應用程式工廠](../development/architecture.md#application-factory)。

<a id="q03"></a>

- [x] **Q03 · 前端 API 契約與可取消載入的共用邊界**（中／中）
  - 依據：`App.vue`、`CreationStudio.vue`、`FluxStudio.vue`、`InpaintStudio.vue`、`ControlStudio.vue`、`ArtworkLibrary.vue` 各有 API helper；錯誤解析與取消方式各自實作。已有 `GenerationPanel.vue`／`jobEvents.ts` 共用邏輯，應沿用。
  - 作法：先統一 HTTP 狀態、字串／結構化 422、非 JSON 回應、AbortSignal 與錯誤型別；抽出確實重複的載入狀態。普通 JSON 與保留大整數的原始 bytes／workflow 下載分開，避免 seed 精度流失。
  - [x] 驗收 Q03-01：共用 ApiError／HTTP 解析與 request scope 覆蓋離線、409／422／500、非 JSON、取消及過期回覆；實際四種 SFC 的 KeepAlive／卸載回歸與瀏覽器未保存內容保留通過。
  - [x] 驗收 Q03-02：四流程實際 GenerationPanel 遺失回應恢復，以及修補／Canny v1、v2 原端點與字串 seed／LoRA 順序通過；原 bytes／文字下載不重新序列化，生成／停止／取消無自動重試。
  - 2026-10-22：前端型別／正式建置與 check:api、既有三組邏輯檢查通過；作品 409 保留筆記／修訂號，真實瀏覽器驗證 422 與四流程切換，模擬引擎只收到一次生成。契約、涵蓋範圍與重跑見 [前端 API](../development/frontend-api.md)。

<a id="q04"></a>

- [x] **Q04 · 清單分頁、摘要查詢與資料成長基準**（中／大）
  - 依據：`backend/jobs.py`、`gallery.py`、`assets.py` 的 `list_all()` 全量取值；`gallery_api.py` 在全量資料上篩選及檢查檔案；`ArtworkLibrary.vue` 同時讀取 `artworks?scope=all` 與 `jobs`，再做瀏覽器搜尋。
  - 作法：以隔離資料量測 100／1,000／10,000 筆的 API 耗時、回應 bytes、記憶體與畫面可操作時間；導入有上限且排序穩定的清單 API，將搜尋／篩選移至後端，詳情按需讀取。必要時建立可索引摘要表與版本化遷移，不破壞歷史 JSON。
  - [x] 驗收 Q04-01：分頁搜尋、收藏／模型／封存組合篩選、跨頁選取比較與最新任務可用；新增／更新資料時沒有重複或漏項，既有 API 相容策略明確。
  - [x] 驗收 Q04-02：在相同硬體／資料集記錄前後指標與事先訂定的效能預算；如果遷移，驗證重跑、失敗回退、舊紀錄與不可變快照，不先宣稱效能提升幅度。

- 2026-10-22：新增三類有上限的摘要 API，作品／任務／素材介面改用分頁、後端搜尋與按需詳情；固定查詢成員避免更新位移，跨頁比較及已選素材保留。100／1,000／10,000 同機合成資料前後 API／流量／記憶體及 UI 指標已記錄並通過預算；舊 API 保留，無 schema／JSON 遷移，詳見 [分頁與驗收證據](../development/list-pagination.md)。

<a id="q05"></a>

- [x] **Q05 · 四工作台一致的未保存內容與關頁保護**（高／中）
  - 依據：`CreationStudio.vue` 註冊 dirty 時的 `beforeunload`；`FluxStudio.vue`、`InpaintStudio.vue`、`ControlStudio.vue` 未見對等保護。`App.vue` 的 KeepAlive 可保留站內切頁內容，無法保證重新整理或關頁後仍在。
  - 作法：統一表單／遮罩 dirty 訊號與離頁警示，明示「保留於本頁」和「已保存」的差異；先處理遺失提示，專用流程草稿／交換仍由 R07 決定，不順便建立不完整格式。
  - [x] 驗收 Q05-01：在真實瀏覽器分別測四流程未保存、已保存、正在保存、筆刷編輯後的重新整理／關頁與站內切換；支援時出現警示，記錄行動瀏覽器不保證觸發的限制。
  - [x] 驗收 Q05-02：提示取消後內容不變；確認離開不觸發生成；未確認提交的原 UUID／端點仍可恢復，且 dirty 提示不把已提交內容誤稱為可自動恢復草稿。與 V01／V02 共用操作證據。

- 2026-10-22：四工作台共用 dirty／保存中離頁保護，KeepAlive 隱藏內容仍受保護；Chrome 隔離資料驗證重新整理／關頁取消、保存中與保存後、實際筆刷及確認離開，模擬引擎提交 0 次。前端建置與四組檢查通過，行動限制及範圍見 [說明與證據](../development/frontend-api.md#unsaved-changes)。

<a id="q06"></a>

- [x] **Q06 · 可重跑品質檢查與瀏覽器回歸入口**（高／中）
  - 依據：`frontend/package.json` 有 build 與三個 check 腳本，尚無統一 test 入口；本輪檔案盤點未見已提交的 CI 或瀏覽器測試設定。現有 Node 邏輯檢查不能代替 DOM、下載、焦點與觸控驗收。
  - 作法：提供單一可失敗即停止的檢查命令，串接後端、前端型別／建置與三組腳本；再加入使用隔離 DATA 與模擬引擎的瀏覽器測試，並建立相應 CI。真實 GPU／觸控保留獨立人工驗收；評估 TestClient 棄用提示與鎖版相容性。
  - [x] 驗收 Q06-01：乾淨安裝使用 lock 檔可重跑，任何子檢查失敗回傳非零；測試不讀寫使用者作品、不啟動真實推論，明列跳過原因及依賴警告處理結果。
  - [x] 驗收 Q06-02：自動覆蓋遺失回應只恢復原請求、修訂衝突保留內容、實際 JSON 下載、鍵盤預覽開關與 390px 基本操作；失敗保存可追溯證據，V01–V06 仍逐項驗收，不一鍵宣稱全站通過。

- 2026-10-22：單一 fail-fast 品質入口、精確鎖版 Playwright、臨時 DATA／模擬引擎與 Windows CI 已加入；乾淨安裝、550 項後端（1 權限跳過）、型別／建置、四組契約及 8 項瀏覽器回歸通過，失敗探針確認非零與證據保存。TestClient 警告保留並記錄相容性，Vite／source-map-js 更新修補版後 npm audit 為 0；範圍及重跑見 [品質指南](../development/quality-checks.md)。

<a id="q07"></a>

- [x] **Q07 · 完整備份、離線還原與資料健全性工具**（中／中）
  - 依據：README 要求停平台後備份整份 `data/`；`docs/validation/inpaint-feather-rtx3060.md` 等另指出 runtime 的整份隔離 DATA／報告需保存。設定 JSON 與比較報告都不能取代完整資料備份。
  - 作法：先提供明確停機條件下的備份／唯讀檢查命令，列出資料庫、素材、作品、job_inputs、control_edges 與選定證據的涵蓋範圍；權重與外部 ComfyUI 目錄另列，不偷偷納入巨量檔案。含 hash manifest，恢復到新目錄驗證後再明確切換。
  - [x] 驗收 Q07-01：在隔離目錄完成備份→還原→引擎離線讀取，核對任務／作品數、精確 seed、來源、遮罩、邊緣圖與圖片 hash；若不能保證一致快照，拒絕備份並說明停機需求。
  - [x] 驗收 Q07-02：損壞／缺檔／空間不足能報告且不覆寫原資料；盤點只讀，修復或清理須另行明確操作，不以重新生成取代遺失的歷史檔案。

- 2026-10-23：新增停機 check／backup／verify／restore 與明確資料啟動命令；全 DATA、外置 DB、選定證據及 SHA256 manifest，目的地只接受新目錄。隔離還原、離線來源／遮罩／邊緣及精確 seed、程序鎖、損壞／缺檔／空間不足／來源變動回歸通過；操作與限制見 [完整備份工具](../operations/data-backup.md)。

<a id="q08"></a>

- [x] **Q08 · UI 導覽、能力狀態與資訊層級**（中／中）
  - 依據：`App.vue` 用 `page`／`studioMode` 切換，首頁固定系統資訊，四種流程同時呈現；頁面未與 URL 同步。元件採靜態匯入，但現有 bundle 大小本身不足以證明載入有問題。
  - 作法：建立可還原的頁面／流程 URL 或 hash，處理返回、重新整理與焦點；讓首次使用可直接看見「連線→選模型→建立作品」的下一步。清楚區分可提交、缺元件、程式已接入但尚未實機驗證；詳細版本／來源保留在可展開區。量測後才評估延遲載入非當前頁。
  - [x] 驗收 Q08-01：直接開啟、返回／前進、重新整理與錯誤網址均有明確結果；站內切換保留表單，重新整理遵守 Q05，焦點與目前導覽標記一致，沒有因恢復網址自動提交。
  - [x] 驗收 Q08-02：以桌面與 390px 完成首次連線、選流程、生成後找到作品、離線查閱；保留未知／未驗證能力提示。共用 token、對比、按鈕狀態與鍵盤操作沿 V06 驗收；若拆包，另比對首屏與切頁耗時。

- 2026-10-23：頁面／四流程／原匯入任務採用 hash URL，返回前進、錯誤網址、焦點及筆記取消離頁驗證通過；KeepAlive／Q05 保留，無自動提交。1440px／390px 隔離首用、明確生成、匯入及引擎離線原圖通過；能力分層、未知／未驗證與大小比較見 [導覽說明](../development/frontend-api.md#navigation)，未拆包或宣稱 V06 全部完成。

<a id="q09"></a>

- [x] **Q09 · 可追溯且可控的故障診斷**（中／中）
  - 依據：`failures.py`／任務 JSON 已保存分類與上游證據，`/api/health` 僅回報 `ok`；目前主模組未提供統一的結構化診斷事件入口。應補跨 API／任務／引擎的排查能力，不重做既有失敗分類。
  - 作法：統一記錄 request／job ID、流程、階段、耗時及錯誤分類；提供可預覽的診斷匯出，區分服務存活、資料可用與引擎連線狀態。引擎離線不應把可用的離線作品庫判成失效。
  - [x] 驗收 Q09-01：用模擬離線、遺失回應、409 及磁碟錯誤追蹤同一任務；原 UUID 恢復不被誤記為新提交，過期觀察與終態區分清楚。
  - [x] 驗收 Q09-02：預設診斷不包含提示詞、圖片、完整 workflow、憑證或不必要的個人路徑；記錄有大小／保留期限限制，產生診斷不連帶修改任務或重新生成。

- 2026-10-23：新增限量記憶體 request／job／workflow／stage／耗時追蹤、明確恢復與過期觀察事件，以及平台／資料／引擎狀態分離。模擬離線、遺失回應、409、提交後磁碟失敗保持原 UUID 且不重送；1440px／390px 預覽與逐字下載、不改任務及敏感值排除通過。保留上限、API／UI 與驗證見 [診斷說明](../operations/diagnostics.md)。

<a id="q10"></a>

- [x] **Q10 · 高風險流程的可讀性與維護規則**（低／中）
  - 依據：`frontend/src/style.css`、部分工作台與後端流程含高密度單行寫法；本輪未見統一 formatter／lint 設定。對同時處理 busy、pending、revision 與恢復的程式，審閱成本較高。
  - 作法：訂定 Python／TypeScript／Vue／CSS 格式與少量有實質價值的靜態檢查；優先整理正在修改的提交、恢復與 UI 狀態邏輯，使用具名函式及清楚的轉移條件。避免一次全庫格式化混入功能差異。
  - [x] 驗收 Q10-01：格式命令可重跑且第二次無差異，檢查入口納入 Q06；整理後能清楚辨識未送出、送出結果未知、確認中與終態的操作邊界。
  - [x] 驗收 Q10-02：純格式／重構與功能改動分開審閱，現有相關測試與前端檢查通過；不為追求抽象而合併不同 workflow 的驗證或更改公開資料格式。

- 2026-10-23：以鎖版 Ruff／Prettier／CSS-tree 建立明確範圍的格式與少量靜態檢查，接入 Q06／CI；16 檔第二次格式零差異、格式語意比對及錯誤探針通過。格式與具名提交／恢復／確認狀態重構分開提交，四流程保存失敗不送出、原 UUID／版本端點恢復、明確回覆清除及後端 revision／終態回歸通過；規則與證據見 [維護指南](../development/quality-checks.md#static-checks) 與 [Q10 驗收](../validation/maintenance-20261023.md)。

#### 與原待辦的去重與依賴

- V01–V06 保留真實 UI 驗收責任；Q05／Q08 是具體行為改善，Q06 是讓可自動化部分持續可重跑，三者不能代替觸控、視覺或硬體實測。
- R07 繼續負責專用流程草稿／交換／比較格式；Q05 先補離頁保護，不另列一套相同功能。
- E05 是推論資源取樣；Q04 是平台清單效能、Q09 是應用診斷，各自量測與驗收。
- D01／D02 與 A01–A07 的部署／官方服務先後不變；本輪沒有新增社群、多租戶、付費、自動重試或自動品質評分範圍。

### E01

<a id="e01"></a>

- [x] **E01 · 可靠辨識無可用執行裝置**
  - [x] 驗收 E01-01：引擎程序內的專案唯讀回報確認目前設定的裝置；nonce／版本／來源驗證，空裝置清單、離線、缺回報及異常資料保持未知，CPU 是有效裝置。
  - [x] 驗收 E01-02：標準／直接 workflow／圖生圖／修補 v1、v2／Canny v1、v2／FLUX 只在新提交取得明確不可用證據時阻擋，保留失敗 UUID；草稿、離線作品、CPU 預覽與原有相容性保護均已回歸。
  - 2026-10-22：545 項後端測試（544 通過、1 項既有 symlink 權限跳過）、前端型別／建置與三組邏輯檢查通過；真實隔離 ComfyUI CPU 模式回報可用、HTTP 故障注入及三種瀏覽器提示通過。未刻意破壞真實 GPU／驅動；見 [操作與限制](../development/runtime-observability.md#execution-device)、[驗收證據](../validation/execution-device-20261022.md)。

### E05

<a id="e05"></a>

- [x] **E05 · 連續資源取樣與任務專用峰值評估**
  - [x] 驗收 E05-01：先定義取樣範圍、頻率與程序歸屬，區分整卡用量、提交前快照及任務專用峰值。
  - [x] 驗收 E05-02：以實際任務驗證量測、保存與顯示；無法可靠歸屬時標示限制，不把單次快照當峰值。
  - 2026-10-23：新任務從首次提交起背景查詢原引擎，獨立 journal 有界保存時間點／缺口及觀察最高值，終態凍結並隨作品保存；不改 revision、不重送生成、不回填歷史。RTX 3060／Animagine 實際取得 22 次取樣，任務與作品一致，離線和 1440px／390px 顯示核對通過。引擎裝置用量不同於 nvidia-smi 整卡用量，任務專用峰值仍為未知；見 [範圍](../development/runtime-observability.md#job-measurements)、[E05 證據](../validation/resource-sampling-20261023.md)。

### V02

<a id="v02"></a>

- [x] **V02 · 羽化 v1／v2 pending 遺失回應的真實瀏覽器補驗**
  - [x] 驗收 V02-01：在隔離資料實際製造未知／遺失回應，核對原 UUID、端點、遮罩／半徑與重新載入後恢復。
  - [x] 驗收 V02-02：確認只查詢原請求、不自動重送，v1 不被新表單改為 v2；保留原證據。

  2026-10-23：1440px／390px 的 v1／v2 × 引擎回覆遺失／平台異常 JSON 共 8 案例，以及未知版本保護通過。原 pending、完整 body／端點、精確 seed、雙素材與處理輸入／羽化半徑保持一致；重載及輪詢不送生成，手動恢復只返回原 UUID 帳本，引擎每案例仍僅一次提交。修正成功 JSON 或明確錯誤攜帶其他任務 ID 時誤清除 pending；原始請求、任務 JSON、呼叫紀錄與畫面保留於測試證據。見 [V02 驗收紀錄](../validation/inpaint-recovery-20261023.md)。V01 實機觸控仍待驗收。

### V03

<a id="v03"></a>

- [x] **V03 · 作品整理、並排比較與人工評分的窄視窗補驗**
  - [x] 驗收 V03-01：在 390px 實際完成篩選、收藏、筆記、封存／還原、未保存保護及修訂衝突處理。
  - [x] 驗收 V03-02：操作原圖並排、參數差異及人工評分的保存／衝突；不以比較報告結果頁的 390px 驗收替代。
  - 2026-10-23：五項 390 × 844 瀏覽器操作完成，雙分頁筆記／評分 409、明確重讀、保存中與 503 保護，以及原圖／workflow bytes、精確 seed 與 LoRA 順序核對通過。修正空篩選提示、預覽保存忙碌狀態與比較區鍵盤捲動；使用臨時合成作品，沒有 GPU 推論或正式資料變更。證據及重跑見 [V03 驗收](../validation/artwork-library-20261023.md)；實機觸控與全站 UI 仍依 V01／V06 待驗收。

### V04

<a id="v04"></a>

- [x] **V04 · 比較與量測介面仍缺少的實際操作驗收**
  - [x] 驗收 V04-01：核對 8 步正／反向多 LoRA 新品質紀錄的條件及品質限制，不借用較早桌面匹配驗收。
  - [x] 驗收 V04-02：實際操作指定 LoRA 的 model／CLIP 強度軸，確認其餘強度、順序、精確 seed 及錯誤處理。
  - [x] 驗收 V04-03：核對固定四案例跨模型結果及案例設定載入，不以兩個 denoise 方案的 UI 驗收概括四案例。
  - [x] 驗收 V04-04：核對任務與作品的量測來源、平台／引擎耗時及未知值顯示，不把效能條件快照等同量測 UI。
  - 2026-10-23：1440px／390px 八項回歸覆蓋有序 8 步品質條件、指定 LoRA 兩種強度軸、四案例逐組載入，以及任務／作品原來源、零與未知量測。另在歷史唯讀副本核對 11 件原作品、八次跨模型並排及 22 次設定還原，來源 DB／原圖／workflow 不變；未新增 GPU 推論或品質預設。證據及限制見 [V04 驗收](../validation/comparison-measurements-20261023.md)。

### V05

<a id="v05"></a>

- [x] **V05 · 一般創作設定交換的實際下載與窄視窗補驗**
  - [x] 驗收 V05-01：在能觀察下載結果的瀏覽器核對創作設定 JSON 檔案、原 bytes、精確 seed 及匯入預覽。
  - [x] 驗收 V05-02：在 390px 驗證匯出、檔案選取／貼上、取消及套用保護；比較方案 JSON 的驗收不替代此格式。
  - 2026-10-23：1440px／390px 十二項瀏覽器回歸核對 checkpoint、圖生圖、FLUX 及作品來源的實際下載、檔名／磁碟 bytes／精確 seed、檔案選擇器與剪貼簿貼上、取消、舊預覽失效及另存新草稿。修正失敗新檔仍保留舊候選、非嚴格 UTF-8 與讀取期間保護；未生成圖片或改正式資料。證據與限制見 [V05 驗收](../validation/settings-transfer-20261023.md)。

### V06

<a id="v06"></a>

- [x] **V06 · 全站視覺規範與無障礙補驗**
  - [x] 驗收 V06-01：逐頁核對視覺狀態、標籤、鍵盤操作、焦點、可讀對比與非顏色狀態提示。
  - [x] 驗收 V06-02：保存各頁桌面／窄視窗的結果及限制；既有工作台與主要導覽驗收不代表全站通過。
  - 2026-10-23：新增 21 項 Chromium 回歸，逐一驗證六主頁／四流程的九個入口與展開、編輯、預覽、讀取、空白及錯誤狀態，保存 1440px／390px 的截圖與 axe JSON。修正文字／漸層對比、收藏 ARIA 值、標題層級、窄版品牌名稱及可捲區焦點。保留 incomplete 判讀與瀏覽器／讀屏限制，不宣稱完整 WCAG 認證；V01-02 實機觸控仍未完成。頁面矩陣及重跑見 [V06 驗收](../validation/ui-accessibility-20261023.md)。

### L01

<a id="l01"></a>

- [x] **L01 · 更多多 LoRA 組合及其他畫風品質比較**
  - [x] 驗收 L01-01：固定像素 LoRA 原來源及獨立鍵名相容副本；Animagine 上完成 14 組原生單／雙／三 LoRA、正反順序、model／CLIP 強度、兩個精確 seed 與兩題材，保存完整版本、原圖、設定及逐圖觀察。
  - [x] 驗收 L01-02：原格式四組雖出圖但全鍵未載入，另存拒絕證據；原生批次零未載入警告，LCM 模糊、造型偏移與裁切等品質限制保留。新六筆歷史條件及舊三筆低對比紀錄分開保存，不當成當前畫風品質通過。
  - 2026-10-23：新增固定來源、排他／可追溯 header 轉換、單組工具與 10 項後端／2 項瀏覽器回歸；615 後端（1 跳過）、建置／契約及 93 Chromium 通過。14 份報告停引擎／平台重啟後僅 GET 核對，正式 DATA 八檔 hash 不變。見 [L01 實測與限制](../validation/style-matrix-20261023.md)。
  - 圖片提醒：優先沿用 R05 已確認的畫風目標圖；換畫風或樣本不足時，品質比對前主動提醒使用者補齊，見 [圖片提供提醒](../planning/anime-style-development.md#image-input-reminders)。

### R01

<a id="r01"></a>

- [x] **R01 · depth／pose 等其他結構參考流程**
  - [x] 驗收 R01-01：逐種核對前處理、控制模型、架構、版本與條件；Canny 的既有驗收不代表其他類型可用。
  - [x] 驗收 R01-02：完成各流程的提交、快照、結果、精確設定還原及實機驗收。
  - 2026-10-23：SDXL pose／depth v3、固定 aux／估計器與控制權重，兩種 RTX3060 唯一生成、同次條件圖／作品及完整還原通過；動漫骨架缺漏、姿勢偏離及深度構圖分界保留。見 [R01 操作與證據](../features/structure-reference.md)。

### R02

<a id="r02"></a>

- [x] **R02 · 畫風與角色參考 adapter**
  - [x] 驗收 R02-01：固定 SDXL Plus ViT-H／編碼器／節點，接入單張嚴格流程、元件登記、來源／224 方圖前處理及完整快照；權重 0／0.6／1 與兩個精確 seed 分開比較。
  - [x] 驗收 R02-02：使用已確認的棕髮綠眼角色，另外比較肖像／書店／公園，12 組 RTX 3060 原圖保存；保留粉髮、服裝帶入、雙人、張傘與背景弱化，不保證身份鎖定或作者畫風完全重現。
  - 2026-10-23：630 項後端（1 既有跳過）、建置／契約與 97 Chromium 通過；12 報告停引擎／改登記／平台重啟後只 GET，1440px／390px 實際下載與精確權重／seed 還原通過，正式 DATA 八檔 hash 不變。見 [R02 證據與限制](../validation/reference-adapter-20261023.md)。本輪沒有訓練，每次只用一張參考；22 檔／20 不同內容與 6 張保留評估見 [圖片用途](../validation/reference-inputs-20261023.md)。
  - 圖片提醒：真實畫風驗收前核對參考／保留評估圖，缺少時提醒使用者提供；角色驗收另確認同一角色的圖片，不借用不同角色的畫風樣本。見 [圖片提供提醒](../planning/anime-style-development.md#image-input-reminders)。

### R03

<a id="r03"></a>

- [x] **R03 · 專用 inpainting 模型與更多羽化／修補品質**
  - [x] 驗收 R03-01：選定並核對專用模型來源與相容性；完成載入、生成、保存及還原驗證。
  - [x] 驗收 R03-02：比較更多素材、半徑與 seed 的接縫、邊界融合及遮罩外保留，保留色偏／截斷等觀察。
  - 2026-10-23：固定 Fooocus head／v2.6 patch＋Animagine，六組專用修補／兩組一般 v2 對照通過生成、唯一作品與完整還原；引擎停止後八組 GET／hash 核對通過。遮罩外像素差皆 0，但 Fooocus 未優於一般修補，色塊／色偏及提示偏離保留；維持實驗選項而非預設。見 [R03 操作](../features/fooocus-inpainting.md)、[逐圖驗收](../validation/fooocus-inpainting-20261023.md)。

### R04

<a id="r04"></a>

- [x] **R04 · Pony 搭配 Canny v2 及其他 LoRA 的實測**
  - [x] 驗收 R04-01：另以 Pony v2 完成無 LoRA、IKEA、LCM、LCM → IKEA 與反向五組 RTX 3060 實測，固定控制權重、原素材、seed、各組取樣條件及順序／強度；不借用舊模型證據推定通過。
  - [x] 驗收 R04-02：五份原邊緣／完整 workflow／唯一作品／快照與設定還原通過；1440px／390px 實際下載、引擎離線／改登記／平台重啟核對不重送。各組另記中空材質與平面線框等品質限制，未建立品質推薦。
  - 2026-10-23：新增單次驗收 CLI、固定可重跑椅子 fixture 及精簡證據 JSON；5 任務／5 作品／5 原邊緣、零自動重試，正式 DATA 8 檔 hash 不變。見 [R04 驗收與限制](../validation/pony-canny-v2-20261023.md)。

### R05

<a id="r05"></a>

- [x] **R05 · 更多模型、seed、素材與作者提示格式的品質比較**
  - [x] 驗收 R05-01：獨立動漫 v1 測試集、正／反向完整文字比較與單組 CLI；Pony／Animagine 三題材、兩個精確 seed、品質標籤與兩種新素材 denoise 0.3／0.6，共 18 件 GPU 原圖及完整設定／版本／hash 保存。
  - [x] 驗收 R05-02：逐圖記錄提示服從、角色一致、畫風與構圖；保留雙人、開書、裁切及高 denoise 臉／手扭曲等失敗。18 份報告停引擎／平台重啟後僅 GET 核對；有限基準不代表全面模型、作者畫風或角色品質通過。
  - 2026-10-23：6 項新增後端及 1440px／390px 操作驗收，完整 605 項後端（1 跳過）、建置／契約與 91 項瀏覽器通過；正式 DATA 八檔 hash 不變。見 [R05 證據與限制](../validation/anime-baseline-20261023.md)。
  - 圖片提醒：指定作者／畫風品質比對前主動核對使用者的目標圖與資料分組；缺圖時可先做無參考基準，該畫風品質保持待驗收。見 [圖片提供提醒](../planning/anime-style-development.md#image-input-reminders)。

### R06

<a id="r06"></a>

- [x] **R06 · 更多模型／工作流程／參數比較軸**
  - [x] 驗收 R06-01：新增 checkpoint 模型、sampler_name、scheduler 三軸，涵蓋文生圖／單張圖生圖；單一變因最多 8 組。schema 2 保存原模型登記與完整設定，舊六軸 schema 1 不改寫。
  - [x] 驗收 R06-02：保存／匯入／匯出、逐組載入與任務／作品／報告追溯通過；生成交易核對原登記，原 UUID 恢復不重送，未生成組保持空，無自動批次／重試／品質評分。
  - 2026-10-23：9 項新增後端整合及 1440px／390px 瀏覽器操作，保留精確 seed、停用 LoRA、原素材與未知版本；來源快照非權重驗證。邊界與證據見 [R06 驗收](../validation/extended-comparisons-20261023.md)。

### R07

<a id="r07"></a>

- [x] **R07 · 局部編輯／結構流程的一般草稿、設定交換及比較方案評估**
  - [x] 驗收 R07-01：評估專用格式與能力描述，完整保存雙輸入、羽化／控制參數及版本；不借用舊格式丟棄資訊。
  - [x] 驗收 R07-02：支援時另驗證保存／匯入／還原／比較；尚未支援時維持明確拒絕與完整 workflow 下載。
  - 2026-10-23：完成四版本的專用格式方案、唯讀能力 API 與桌面／390px 工作台說明；目前三種操作維持不支援。修正一般草稿默默丟棄遮罩／控制參數的問題，POST／PUT、交換及比較明確拒絕且不部分寫入；有限保留既有回讀封套相容。四版本原任務／作品完整還原及 workflow／64 位 seed 保留通過。R07 是評估及拒絕邊界驗收，不表示專用草稿／交換／比較已上線；見 [R07 決策與證據](../development/specialized-workflow-formats.md)。

### T01

<a id="t01"></a>

- [x] **T01 · 確認實際訓練需求**
  - [x] 驗收 T01-01：依 R02 偏差決定畫風／角色分開的 SDXL UNet LoRA 候選，固定 Animagine 基底身分、用途／排除範圍、兩路徑各 12 件未來比較及四面向人工判準；推論參數、參考圖、資料準備與實際權重更新明確區分。
  - 2026-10-23：需求 v1 與圖片提醒／曝光界線完成，未安裝 trainer、未訓練或新增 GPU 工作；T02 之後仍依使用者排序 R01 → R03，T03／T04 另排。見 [訓練需求](../training/requirements.md)、[T01 驗收](../validation/training-requirements-20261023.md)。
  - 圖片提醒：決定試訓後依 T02 缺項提醒使用者完成審查或補齊訓練／獨立評估圖；需求討論不要求先備齊訓練集。

### T02

<a id="t02"></a>

- [x] **T02 · 資料集、標註、版本與訓練工具介面評估**
  - [x] 驗收 T02-01：完成 v1 清單／Schema、單行 caption／角色／來源審查、原作分組／固定分割／曝光、版本 hash 與本機檢查／不可覆寫出口；評估固定 sd-scripts 資料介面並保留可追溯紀錄。
  - 2026-10-23：既有 22 檔各建畫風／角色清單，10 張訓練候選、6 張開發評估、6 張排除；caption／來源與角色身分未完成，真實資料出口正確拒絕。合成資料出口與驗證通過，沒有安裝 trainer 或開始訓練。見 [契約與操作](../training/dataset-contract.md)、[工具介面](../training/tool-interface-research.md)、[T02 驗收](../validation/training-dataset-20261023.md)。
  - 圖片提醒：實際訓練前核對每種畫風的訓練／評估分割、標註與來源，先沿用適用的既有資料，只提醒補齊缺少部分；T04 最終驗收另確認保留集未被反覆調參使用。見 [圖片提供提醒](../planning/anime-style-development.md#image-input-reminders)。

### T03

<a id="t03"></a>

- [x] **T03 · 訓練獨立環境與 GPU 資源協調**
  - [x] 驗收 T03-01：規劃與平台／推論分離的環境，驗證佔用與釋放、衝突及失敗恢復。
  - [x] 驗收 T03-02：記錄訓練專用資源需求，與 E04 聯動，不讓訓練干擾既有生成任務。
  - 2026-10-25：固定獨立 Windows trainer／依賴／tokenizer，提供封存 run、明確停止／完整狀態續訓及本機生成互斥；RTX 3060 自製幾何資料實測拒絕衝突、停止釋放及新 UUID 續訓至 step 3。上游步數重設失敗保留，修正後核對最終 state。作者圖片未訓練，1024／RTX 4080／畫風品質與 E04 其餘工作負載未認列。見 [操作](../training/runtime.md)、[實測與資源](../validation/training-runtime-20261025.md)。

### T04

<a id="t04"></a>

- [x] **T04 · 訓練產物回登與評估**
  - [x] 驗收 T04-01：定義模型庫回登、來源／版本／hash／訓練條件及固定比較流程，保存品質限制。
  - 2026-10-25：T03 `db7ab91` 先 commit／push 後實作；完整產物／狀態驗證、來源 sidecar、原生 LoRA 模型庫回登、三題材兩 seed 的 12 格比較與人工模板完成。合成 LoRA 在 RTX 3060 原生載入、保存及引擎離線查回／完整還原通過；只實際生成兩件技術案例，作者品質與最終保留圖仍未認列。見 [操作](../training/artifacts.md)、[技術驗收](../validation/training-artifacts-20261025.md)。

<a id="v01-01"></a>

### V01-01 · 已完成的遮罩操作驗收

- [x] 驗收 V01-01：實際操作筆刷、擦除、反相、PNG 載入與保存，核對縮放座標及未保存保護。

2026-10-23 的 1440px／390px Chromium 案例核對畫布與保存 PNG 的逐像素雜湊。主指標、越界捕獲、取消、停用及第二指模擬回歸通過，實機觸控仍由 V01-02 追蹤。 [瀏覽器驗收](../validation/mask-editor-20261023.md) · [V01-02 待驗收](../planning/roadmap.md#v01)


<a id="roadmap-archive-20261114"></a>

## 2026-11-14 · 從 ROADMAP 移入的完成說明

以下保留原記錄的範圍與限制；並非本輪重新完成硬體或模型驗收。

### P0：硬體、相容性與量測


已完成，原驗收條件與證據移至 [CHANGELOG E02](#e02)。[RTX 4080 實機紀錄](../validation/rtx4080-workflows-20261026.md)保存八個固定流程、離線核對與失敗原因；不代表未測變體或訓練通過。


已完成，原驗收條件與證據移至 [CHANGELOG E03](#e03)。[兩機對照與獨立較高負載](../validation/hardware-comparison-20261026.md)保留 OS／驅動差異、單次觀察與未知峰值，未宣稱普遍加速或最低需求。


已完成，原驗收條件與證據移至 [CHANGELOG E04](#e04)。[資源登記](../validation/hardware-resources-20261026.md)分開保存九筆推論與 512／1024 自製幾何技術訓練、原模型／環境／取樣定義及 CP950 失敗／UTF-8 修復。未知峰值保留 null，沒有作者圖訓練或長時間容量保證。


2026-10-30 已完成 [UX01 候選審查計數與 UX01-01 驗收](#ux01)：只統計已保存 train 候選，標註通過、待處理候選、保留／排除及出口狀態分開；未保存、來源、角色、原圖與最終 test 保護保留。1280×800／1440×900／1920×1080 的驗收與原始問題記錄移至 CHANGELOG。


2026-10-30 已完成 [UX02 窄視窗審查與 UX02-01 驗收](#ux02)：1000px 以下依序排列縮圖導覽、原圖及標註表單，390px 主圖由 0×0 恢復為 220×220；原 390px 審查／保存／匯出／衝突案例通過，最終 test 與未保存保護保留。桌面三尺寸的四階段版型及流程回歸通過；不代表全站手機版或實機觸控完成。

### P5：FLUX.1 [schnell] 實機接入

使用者要求：實作前先依官方資料對照 RTX 3060 12 GiB、實際 RAM 與磁碟；如需量化／卸載或改用 RTX 4080，先說明限制與依據，再安排下載／GPU 試跑。官方最低值未提供時保持未知，不能把另一份對話的 GGUF Q4／32GB RAM 建議當成已驗收。已核對來源與候選路線見 [3060 前置判斷](../models/flux-rtx3060-planning.md)；GGUF 另需節點／來源／流程驗證，尚未安裝。


2026-10-25 已完成 [F01 固定四元件安裝與完整 SHA256](#f01)，完整條目已移至 CHANGELOG；此錨點保留既有連結。沒有以其他來源或 GGUF 替換固定版本。


F02 的逐元件條款記錄與所列 3060 原生配置觀察已移至 [CHANGELOG](#f02)。主模型 FP8／CUDA BF16 cast、CPU 編碼器與 RAM／VRAM 已有 [實際證據](../validation/flux-runtime-20261025.md)，最低需求及未觀察的 kernel 精度仍未知；M02 來源缺口保留。F03 → F04 已分別完成 [平台保存與受控 OOM](#f03)、[固定 LoRA 與 VAE 圖生圖](#f04)；32 GiB RAM、較大尺寸、Redux／身份參考及 RTX 4080 不能直接認列通過。


已完成，原驗收敘述移至 [CHANGELOG](#f03)。[實際證據](../validation/flux-generation-20261025.md)只涵蓋固定 512 FP8／CPU 配置；OOM 為實際 CUDA allocator 的受控配額故障注入，不代表自然顯存門檻或更大尺寸通過。


已完成，完整驗收敘述移至 [CHANGELOG](#f04)。[實際證據](../validation/flux-extensions-20261025.md)只涵蓋固定 PVC LoRA、原生 VAE 圖生圖與所列 512 配置；未知 LoRA、Redux／IP-Adapter、身份保證及混合流程保持停用。後續需要指定作者／角色圖片時，提醒依 [圖片備註](../models/flux-extensions.md#下一輪圖片提醒)完成審查與保留圖確認。

<a id="backend-backlog"></a>

### UI 獨立能力：分類容量、全域任務與顯示偏好


N05、N06 與 N07 已交付。後續候選見[待評估提案](../planning/roadmap.md#conditional-followups)。

#### 狀態與證據

| 編號 | 優先級／狀態 | 交付證據 | 已交付範圍 |
| --- | --- | --- | --- |
| N07 分類容量 | P1／已交付 | [手動背景掃描、去重、快取與取消](#n07) | 本機模型與作品的邏輯大小 |
| N05 全域任務抽屜 | 已交付生成任務 | [跨頁追蹤與原任務定位](#n05) | 生成任務 |
| N06 顯示偏好保存 | 已交付 | [同瀏覽器還原排版與展開狀態](#n06) | 同瀏覽器 |

N07 的唯一含義沿用 [UI 規格](../ui-redesign/PLAN.md#原提案編號與交付範圍) 新增能力表的「模型／作品分類容量」。原 v3 文字曾重用 N07 表示尺寸能力，已移除該處錯誤編號；尺寸驗證仍按 F07 與各流程契約處理。


<a id="storage-category-api"></a>

### N07：原計量、API 與驗收規格（歸檔）

本節保留當時的設計與驗收條件。請查閱[現行掃描 API](../development/storage-scan-api.md#storage-category-api)取得目前端點與回覆欄位。

#### 資料範圍與計量

1. 掃描範圍由後端解析既有受管理模型目錄、已登記的額外模型目錄及作品庫輸出。用戶端送出空 JSON 物件即可啟動。掃描採後端確認的範圍。
2. 平台主機本機路徑與遠端／容器內引擎路徑分開。無法從平台讀取的引擎檔案系統標為「此部署無法統計」，不當成空目錄或 0 GB。
3. 每個磁碟區先保留獨立統計，再在口徑相容時加總。根目錄重疊先消除；junction、符號連結避免循環；硬連結以可靠的磁碟區與檔案身分去重，不能只比較檔名。
4. 模型與作品路徑重疊或共享檔案時，兩類均標為不完整。共用檔案從兩類的用量排除。
5. 清楚區分檔案邏輯長度與磁碟實際配置量。壓縮、稀疏檔與硬連結都可能造成差異；不得直接用邏輯檔案長度扣除磁碟已用量來聲稱「其他」容量。
6. 「其他」只有在同一磁碟區、相容計量口徑、掃描範圍完整且沒有歸屬衝突時才能產生剩餘值；跨磁碟、部分失敗、統計不一致或結果為負時維持未知。分段條不能用預覽比例或估計值補齊。
7. 儲存及傳輸以整數 bytes 為準；畫面以 `bytes / 10^9` 顯示 GB。保留精度與四捨五入規則，百分比只在有效分母下計算。

#### 掃描生命週期與 API

| 介面 | 行為 |
| --- | --- |
| `POST /api/storage/scans` | 明確啟動背景工作，回傳 scan ID；相同範圍同時只執行一份，讀取頁面不自動觸發全磁碟掃描 |
| `GET /api/storage/scans/{id}` | 回報 `queued/running/completed/partial/cancelled/failed`、範圍、時間、已檢查項目數與可讀錯誤；不知道剩餘工作時不用假的進度百分比 |
| `POST /api/storage/scans/{id}/cancel` | 合作式取消，立即停止接續遍歷；保留取消狀態，不把部分數字發布為完整分類容量 |
| `GET /api/storage/categories` | 讀取最後可靠快取，包含逐類／逐磁碟區 bytes、計量口徑、完整性、起訖時間、範圍版本及過期原因 |

背景掃描限制併發、記憶體、檔案數與執行時間，避免阻塞生成與主 API。掃描中仍可看上次完整結果，但須標示時間與過期狀態；修改目錄或版本後舊快取不得冒充新範圍。程序中斷後能辨識未完成工作，且不因輪詢或重開頁面重複啟動。

#### 介面接線與完成條件

- 摘要的「尚未統計」連到實際掃描操作與範圍說明；未掃描、取消、部分失敗與真正的空分類是不同狀態。
- 分段條、圖例與明細共同使用同一份分類結果，逐項提供 GB。未知分類不佔據虛構色段，不能將磁碟已用條重新上色冒充分類條。
- 自動測試需覆蓋：空目錄、跨磁碟、重疊根路徑、硬連結、junction 循環、不可讀／消失的檔案、稀疏／壓縮口徑、掃描取消、程序重啟、過期快取與目錄變更。
- 瀏覽器驗收需沿同一份隔離目錄資料完成：首次未掃描 → 啟動 → 掃描中 → 完成 → 更新範圍 → 過期 → 部分失敗／取消。畫面數字必須能由 API 原始 bytes 對照重算。

實際操作與本機／容器範圍見[分類容量](../operations/setup-and-operations.md#storage-categories)。


上述為原規格與驗收要求的留存，不表示真實多磁碟、壓縮／稀疏檔等本輪已補驗；補驗仍見 [ROADMAP](../planning/roadmap.md#conditional-followups)。
