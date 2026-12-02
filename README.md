# Model Atelier

個人 AI 圖像創作與實驗工作台。Vue 3／TypeScript 前端與 FastAPI 後端透過獨立 ComfyUI 生成圖片，作品、素材、設定與 SQLite 資料保存在本機。

## 快速開始

Windows／PowerShell 先準備 Git、Python 3.12 與 Node.js 24，從專案根目錄執行：

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements/runtime.lock.txt
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..
.\scripts\start-local.ps1
```

開啟 [本機平台](http://127.0.0.1:8000/)。前端由 FastAPI 提供，不需另啟 Node。生成另需安裝 ComfyUI、相容 PyTorch 與模型權重；既有環境可另開終端執行 `./scripts/start-comfyui.ps1`。完成安裝後也可使用 `start-all.bat` 啟動兩者並開啟瀏覽器。

詳細安裝、啟停、埠、跨機搬移與排錯以 [安裝與操作](docs/operations/setup-and-operations.md) 為準；選用 Docker 的獨立資料卷及 8001 埠見 [Docker 部署](docs/operations/docker.md)。新資料庫不附作品或權重，引擎離線時仍可整理已保存資料。

## 第一次生成

1. 啟動平台與 ComfyUI，在設定頁確認引擎網址，預設為 `http://127.0.0.1:8188`。
2. 同步模型庫，選擇 checkpoint 並核對架構、版本與工作流程；空清單表示仍需安裝模型。
3. 在創作工作台填入描述與參數，明確按下「生成圖片」。保存草稿、載入設定、切換分頁都不會自動生成。
4. 任務完成後明確匯入作品庫。提交回應遺失時使用原請求恢復入口，避免重複提交。
5. 已匯入作品可離線預覽、下載原圖與 workflow，並載入支援流程的原設定。

## 主要能力與邊界

| 範圍 | 操作與限制 |
| --- | --- |
| 創作 | 文生圖、單張圖片重繪、精確 Seed、草稿與設定交換；[最多四個有序 LoRA](docs/models/lora-library.md#ordered-lora)。batch 固定 1。 |
| 中文提示詞 | [本機 Ollama 轉換器](docs/features/prompt-converter.md)：中文轉英文、預覽及明確套用；另需安裝本機小型模型，不會自動生成圖片。 |
| 局部修補 | 遮罩筆刷／擦除／PNG、[v1／v2 修補與羽化](docs/features/inpainting.md)、[Fooocus 實驗流程](docs/features/fooocus-inpainting.md)及[專用草稿、設定交換與比較](docs/development/specialized-workflow-formats.md)。 |
| 結構與單張參考 | [Canny 與 CPU 預覽](docs/features/controlnet.md)、[Pose／Depth](docs/features/structure-reference.md)、[SDXL 畫風／角色參考](docs/models/ipadapter-reference.md)。不保證身份鎖定或姿勢完全一致。 |
| FLUX | [固定四元件安裝](docs/models/flux-installation.md)、[Schnell 文生圖及保存／復原](docs/models/flux-workflow.md)、[獨立 LoRA／VAE 圖生圖](docs/models/flux-extensions.md)。僅認列已驗收配置，未知組合與身份參考停用。 |
| 作品、素材與實驗 | [搜尋、收藏、筆記、評分、封存及並排比較](docs/features/artwork-library.md)；[有限比較方案、任務關聯與 JSON 報告](docs/features/experiment-plans.md)。封存不釋放檔案，各組生成需明確操作。 |
| 訓練 | [資料審查、準備／開始／停止／續訓與產物](docs/training/workspace.md)，使用獨立 Windows 環境及 SDXL UNet LoRA。審查資料不會啟動訓練；幾何技術驗收不代表作者畫風／角色品質通過。 |
| 系統與維運 | [引擎裝置回報](docs/development/runtime-observability.md#execution-device)、[執行量測](docs/development/runtime-observability.md#job-measurements)、[可預覽的診斷匯出](docs/operations/diagnostics.md)、[停機備份還原](docs/operations/data-backup.md)。觀察值不代表任務專用峰值或最低硬體需求。 |

平台預設只供本機使用，沒有多租戶登入或付費服務。使用遠端引擎時，必要的提示詞與輸入圖會送往該引擎；完整存取邊界見 [本機存取與角色](docs/operations/setup-and-operations.md#local-access)。

已有 RTX 3060／4080 的固定案例，更多配置與真正畫風／角色訓練品質仍需各自驗收。[實機與歷史證據](docs/README.md#實機與歷史證據) 保留各次條件與限制。模型安裝或生成成功不代表來源授權已核實，Pony 與 FLUX 的條款／上游缺口見 [模型來源文件](docs/README.md#模型與-flux)。

## 目前使用的模型

下表列出專案工作流程、預設設定與技術驗收使用的主要模型及配套權重。版本欄也列出部分權重的固定來源修訂。各環境實際可用的模型以平台連線檢查與模型庫同步結果為準。

| 類別 | 模型 | 版本／來源修訂 | 用途 |
| --- | --- | --- | --- |
| 圖像生成 | [Pony Diffusion V6 XL](models/pony-v6-xl.json) | V6 XL（SDXL） | 標準文生圖與圖生圖的基底，用於動漫、角色與風景配方。 |
| 圖像生成 | [Animagine XL 4.0 Opt](models/animagine-xl-4.0-opt.json) | 4.0 Opt（SDXL） | 動漫插畫的生成基底，也用於 Fooocus 修補與本機 LoRA 訓練驗收。 |
| 圖像生成 | [FLUX.1 Schnell](docs/models/flux-workflow.md) | FLUX.1 Schnell（原始 BF16 權重） | 執行 FLUX 專用文生圖，也支援專用 LoRA 與原圖重繪流程。 |
| 圖像生成 | [Krea 2 Turbo](docs/models/krea2-workflow.md) | Turbo FP8 scaled | 在簡易與進階工作台執行 8 步文生圖，支援方形、直幅與橫幅。 |
| FLUX 元件 | [CLIP-L](models/flux1-schnell-plan.json) | FP16，`6af2a98e3f61` | 將提示詞編碼為 FLUX 的全域文字條件。 |
| FLUX 元件 | [T5-XXL](models/flux1-schnell-plan.json) | FP8 E4M3FN scaled，`6af2a98e3f61` | 將提示詞編碼為 FLUX 的逐 token 文字條件。 |
| FLUX 元件 | [FLUX Autoencoder](models/flux1-schnell-plan.json) | `741f7c3ce8b3` | 將生成的潛空間資料解碼為圖片，並在圖生圖時編碼輸入圖。 |
| Krea 2 元件 | [Qwen3-VL 4B](models/krea2-turbo-plan.json) | FP8 scaled，`588feaf955b0` | 將使用者輸入的提示詞原文編碼為 Krea 2 的生成條件。 |
| Krea 2 元件 | [Qwen Image VAE](models/krea2-turbo-plan.json) | `588feaf955b0` | 將 Krea 2 生成的潛空間資料解碼為圖片。 |
| LoRA | [LCM LoRA SDXL](models/lcm-lora-sdxl.json) | `a18548dd4956` | 用於 SDXL 少步數取樣與加速比較。 |
| LoRA | [IKEA Instructions LoRA SDXL](models/ikea-instructions-lora-sdxl.json) | `eaa7f67c93be` | 生成黑白說明書風格，並測試 LoRA 串接順序與強度。 |
| LoRA | [Pixel Art LoRA SDXL](docs/models/pixel-art-lora-sdxl.md) | 上游 `5440ac9c42ab`，ComfyUI 相容副本 `key-map-v1` | 使用相容副本生成像素畫，並與其他 LoRA 組合比較。上游原始權重用於轉換與來源核對。 |
| LoRA | [FLUX Schnell PVC Style LoRA](models/flux-schnell-pvc-style-lora.json) | `183e446eaf99` | 為 FLUX 文生圖加入 PVC 公仔風格，並測試 LoRA 強度。 |
| LoRA | [本機訓練的 SDXL UNet LoRA](docs/training/artifacts.md) | 依訓練 run UUID 識別 | 用於幾何範例的訓練、產物回登與生成比較。 |
| ControlNet | [SDXL Canny ControlNet](models/controlnet-canny-sdxl-1.0-fp16.json) | 1.0 FP16 | 用參考圖的邊緣線約束生成構圖。 |
| ControlNet | [SDXL OpenPose ControlNet](models/controlnet-openpose-sdxl-1.0.json) | 1.0 FP16 | 用姿勢骨架圖引導生成時的人物姿勢。 |
| ControlNet | [SDXL Depth ControlNet](models/controlnet-depth-sdxl-1.0-fp16.json) | 1.0 FP16 | 用深度圖引導生成時的前後層次與空間配置。 |
| 參考圖前處理 | [DWPose 與 YOLOX-L](models/structure-preprocessors.json) | `dw-ll_ucoco_384.onnx`、`yolox_l.onnx`（`1a7144101628`） | 從參考圖偵測人物並擷取姿勢骨架，提供給 OpenPose ControlNet。 |
| 參考圖前處理 | [Depth Anything V2 Small](models/structure-preprocessors.json) | V2 Small，`03876f8651c7` | 從參考圖估算深度圖，提供給 Depth ControlNet。 |
| 單張圖像參考 | [IP-Adapter Plus SDXL ViT-H](models/ip-adapter-plus-sdxl-vit-h.json) | SDXL Plus ViT-H，`018e402774ae` | 根據一張參考圖的特徵，引導生成的畫風或角色外觀。 |
| 單張圖像參考 | [CLIP Vision ViT-H/14](models/clip-vision-vit-h.json) | ViT-H/14，`018e402774ae` | 擷取參考圖的視覺特徵，供 IP-Adapter 使用。 |
| 局部修補 | [Fooocus Inpaint Head 與 Patch](docs/features/fooocus-inpainting.md) | Head 1、Patch 2.6 | 搭配 Animagine XL 4.0 Opt，重繪原圖中使用者遮罩標記的區域。 |
| 提示詞轉換 | [Qwen3.5 2B](docs/features/prompt-converter.md) | Ollama 預設標籤 `qwen3.5:2b` | 在本機把中文描述轉成英文圖像提示詞，供使用者預覽與套用。 |

## 文件入口

| 目的 | 入口 |
| --- | --- |
| 第一次操作 | [新版 HTML 圖文教學](docs/guide/index.html)：依目前桌面介面與新截圖編排，下載後可離線閱讀、點圖放大與列印。 |
| 找功能、API、模型、訓練或驗收文件 | [分類文件總覽](docs/README.md)，功能細節由各主題文件維護。 |
| 找啟動器、依賴、品質設定與部署檔 | [專案目錄分類](docs/README.md#專案根目錄與工具分類)。 |
| 看目前 UI 與驗收 | [正式交付現況](docs/ui-redesign/INTEGRATION-NOTES.md)、[桌面驗收](docs/ui-redesign/ACCEPTANCE.md)、[原始 preview](docs/ui-redesign/preview.html)。 |
| 看尚未完成的工作 | [ROADMAP](docs/planning/roadmap.md)集中追蹤待實作、待驗收及外部證據。 |
| 查版本變更與舊決策 | [CHANGELOG](docs/history/changelog.md)，歷史測試數不代表目前全量驗收結果。 |
| 開發與回歸 | [架構](docs/development/architecture.md)、[前端通訊與生命週期](docs/development/frontend-api.md)、[品質檢查](docs/development/quality-checks.md)。 |

備份或搬機前先停止所有資料寫入者，再依停機備份流程操作；不要直接複製正在寫入的 SQLite，也不要以整包虛擬環境搬移代替重建環境。程式與測試在 Git，模型權重、原始圖片、`data/`、`runtime/` 及虛擬環境不納入 Git。
