# F01：固定 FLUX 元件安裝與驗檔

使用平台 `.venv` 檢查來源、安裝、續傳或離線驗證固定四份權重。安裝工具在 CPU 上核對檔案，GPU 出圖有獨立的實測條件。 [安裝實測](#目前實測與下一步)

## 先確認硬體與存取

固定四份權重合計 27.49 GiB。下載時每個使用的磁碟區另需預留 2 GiB，請以 `check` 的當前容量報告為準。RTX 3060 12 GiB 的 VRAM 無法完整容納原始 BF16 主模型，部署前請核對主機 RAM、磁碟與預定流程的精度／卸載設定。已有 RTX 3060 與 RTX 4080 的固定配置實測，見[下方硬體與出圖紀錄](#目前實測與下一步)。 [硬體選型依據](flux-rtx3060-planning.md)

1. 用自己的帳號開啟 [BFL FLUX.1-schnell](https://huggingface.co/black-forest-labs/FLUX.1-schnell)，自行閱讀並完成頁面要求的存取條件。網頁能登入不代表本機程式已登入，也不代表固定權重已獲准存取。
2. 在專案目錄的 PowerShell 執行官方 CLI：

```powershell
.\runtime\ComfyUI\.venv\Scripts\hf.exe auth login
```

此命令使用目前 ComfyUI 環境已有的官方 `hf`。新機若尚無 CLI，先按 [Hugging Face 官方 CLI 安裝說明](https://huggingface.co/docs/huggingface_hub/guides/cli)安裝，再執行 `hf auth login`；不要複製舊機的 Python 虛擬環境。由使用者在本機完成登入，平台不代為接受存取條件。不要把 token 放到聊天、命令參數、`.env`、manifest 或 Git。

工具依官方 [環境變數契約](https://huggingface.co/docs/huggingface_hub/package_reference/environment_variables)讀取 `HF_TOKEN`，否則讀取 `HF_TOKEN_PATH`／`HF_HOME/token`；未另設時是使用者的 `.cache/huggingface/token`，亦尊重 `XDG_CACHE_HOME`。只讀取現有登入資料，不保存新憑證；報告僅含 `credential_available` 布林值。token 只附於固定 BFL HTTPS 來源，公開編碼器、CDN 及其他重新導向不會收到它；HTTP 降級會停止。

## 檢查、下載與完整驗檔

```powershell
# HEAD 檢查四個來源、檔案大小／partial／安裝鎖與整體磁碟預算。
.\.venv\Scripts\python.exe -m scripts.install_flux check

# 四份必要來源皆通過後，才開始寫入／續傳；最後逐份完整驗證 SHA256。
.\.venv\Scripts\python.exe -m scripts.install_flux install

# 離線重新讀取四份完整檔案核對大小及 SHA256，不讀取憑證或連網。
.\.venv\Scripts\python.exe -m scripts.install_flux verify
```

`check` 不建立目錄、不雜湊權重或下載檔案內容；同大小正式檔為 `present_unverified`。`ready_for_install=true` 只是本次來源／磁碟／檔案預檢可繼續，不能當成已安裝。`verify` 只有四份檔案都符合固定大小及完整 SHA256，才回報 `current_files_verified=true`；仍不代表引擎讀到檔案或 GPU 能生成。CLI 的退出碼 0 表示該命令條件通過、2 表示 check／verify 有缺項、1 表示無法檢查或安裝錯誤，使用者中止為 130。

`install` 先完整驗證已有正式檔，再檢查所有仍需安裝的固定來源及整體磁碟容量；任一來源拒絕時，不先下載其他公開編碼器。依序下載，使用現有有限重試、Range 續傳、2 GiB 餘量、獨占元件安裝鎖及完整 SHA256 後才發布的機制。401／403 不自動重試；連線中斷保留 `.part`，重新執行同命令可續傳。已有四份正確檔案時可離線沿用，不要求再次下載。

正式檔案大小／hash 不符時拒絕覆寫。下載內容 hash 不符時保留 partial，不發布；確認後可針對該元件明確重新下載，例如：

```powershell
.\.venv\Scripts\python.exe -m scripts.install_flux install --restart-role diffusion_model
```

角色限 `diffusion_model`、`vae`、`clip_l`、`t5xxl`，可重複指定。只清空所選元件的 partial；正式檔不覆寫，其他元件 partial 不清除。安裝鎖存在時，先確認原安裝程序是否仍執行，不要直接刪除使用中的鎖。中斷後重新執行會重查已完成檔案，之前已驗證的元件保留，不提供四份一起回滾或自動清理。

## 固定來源與產物

來源、完整 revision、bytes 及 SHA256 沿用 [固定 manifest](../../models/flux1-schnell-plan.json)，並由程式固定登記再次核對；不接受任意 URL、模型或目的路徑。主模型與 VAE 使用 BFL 固定修訂；CLIP-L／T5 使用 ComfyUI 範例引用的固定整合修訂。

| 角色 | `runtime/ComfyUI/models/` 下的正式檔 |
| --- | --- |
| diffusion_model | `diffusion_models/flux1-schnell.safetensors` |
| vae | `vae/ae.safetensors` |
| clip_l | `text_encoders/clip_l.safetensors` |
| t5xxl | `text_encoders/t5xxl_fp8_e4m3fn_scaled.safetensors` |

新安裝檔旁保存 `.provenance.json`，記錄來源、修訂、大小、SHA256、當次完整驗證與逐元件授權查核狀態，沒有憑證或 CDN 簽名 URL。側錄不能替代重新驗檔；`verify` 不靠側錄認定正確。F01 當時的 `terms_verified=false` 保留為歷史；後續新安裝依 [F02 查核](flux-component-licenses.md)記錄 BFL 已讀全文、編碼器轉檔鏈未完整核實的差別，不回填既有側錄。

## 快速唯讀預檢

模型庫的「FLUX.1 接入準備」（`GET /api/model-plans/flux1-schnell`）和下列命令都讀取受管理的本機模型目錄與磁碟容量。即使平台選用遠端引擎，預檢報告仍屬於本機。此步驟可在引擎離線時執行；磁碟估算計入全部元件及預留容量。

```powershell
.\.venv\Scripts\python.exe -m scripts.flux_preflight
```

結束碼 0 表示磁碟預算足夠，2 表示不足或未知，1 表示來源或預檢錯誤。這份報告以 `present_unverified` 標示同大小檔案，`size_mismatch` 標示大小不符，`unknown` 標示無法確定的路徑或檔案。API 的 `download_supported`、`current_files_verified`、`generation_supported` 均為 `false`，對應此端點只做本機盤點的範圍。查完容量後，可用 `install_flux check` 檢查來源存取，以 `install` 下載，以 `verify` 完整核對 SHA256。

## 目前實測與下一步

- 2026-10-25 的 F01 在 RTX 3060 12 GiB／約 64 GiB 系統 RAM 的主機完成來源存取、下載與四份完整 SHA256。 [安裝與離線驗檔紀錄](../validation/flux-installation-20261025.md)
- RTX 3060 的 F02 固定案例以 512 × 512、4 步、FP8 e4m3fn 主模型及 CPU 編碼器完成原生出圖。F03、F04 另記錄平台生成保存、LoRA 與 VAE 圖生圖的配置。 [F02 原生出圖](../validation/flux-runtime-20261025.md) · [F03 平台驗收](../validation/flux-generation-20261025.md) · [F04 擴充驗收](../validation/flux-extensions-20261025.md)
- 2026-12-03 在 RTX 4080 16 GiB 補驗相同的 F02 512 × 512 配置。更大尺寸、32 GiB 系統 RAM 及其他精度依各配置另驗。 [RTX 4080 紀錄](../validation/rtx4080-followups-20261203.md#f02-flux-固定精度與卸載)

<a id="source-selection"></a>

## 固定來源、快速預檢與來源選型歷史

2026-10-04～05 的固定元件選型、磁碟快照及當時的驗收範圍已收錄於[早期 FLUX 整合紀錄](../validation/flux-integration.md#source-selection)。要檢查這台電腦的目錄及容量，可直接使用[快速唯讀預檢](#快速唯讀預檢)。
