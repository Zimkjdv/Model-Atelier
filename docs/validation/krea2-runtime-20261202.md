# K01 · Krea 2 Turbo 本機出圖

首輪基線採 Windows／RTX 3060 12 GB。固定權重、官方模板提交及提示詞參數記在清冊。下載連結使用清冊內固定的 Hugging Face revision，SHA256 來自該 revision 的 LFS metadata。Comfy-Org 模型卡連到 Krea 2 Community License，逐一核對三個本機檔案的 SHA256 才可提交。 [固定清冊](../../models/krea2-turbo-plan.json) · [ComfyUI 官方文件](https://docs.comfy.org/tutorials/image/krea/krea-2) · [權重發布來源](https://huggingface.co/Comfy-Org/Krea-2/blob/588feaf955b08b9ac4723eeb751752ab045dba71/README.md) · [Krea 2 條款](https://www.krea.ai/krea-2-licensing)

## 重跑方式

將三個 `.safetensors` 依清冊的 `path` 放在 `runtime/ComfyUI/models/`。從專案根目錄啟動隔離引擎，使用相同 ComfyUI Python 與專用輸出目錄。CPU／GPU 或記憶體設定如有調整，保留兩次配置與實際結果。

```powershell
$kreaValidationRoot = Join-Path (Get-Location).Path 'runtime/k01'
New-Item -ItemType Directory -Force -Path "$kreaValidationRoot/user","$kreaValidationRoot/output" | Out-Null
Set-Location runtime/ComfyUI
.\.venv\Scripts\python.exe main.py --listen 127.0.0.1 --port 8196 --disable-auto-launch --disable-api-nodes --disable-all-custom-nodes --user-directory "$kreaValidationRoot/user" --output-directory "$kreaValidationRoot/output" --input-directory "$kreaValidationRoot/input" --temp-directory "$kreaValidationRoot/temp"
```

在另一個終端機回到專案根目錄執行。省略 `--run` 可先核對權重及即時節點選項。

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_krea2_runtime --run
```

API workflow 取自官方模板的文生圖主路徑，8 步、CFG 1、Euler／simple、batch 1。提示詞直接交給 K2 文字編碼器，負向 conditioning 清零。先跑 1024 × 1024，再跑直幅 1024 × 1280、橫幅 1280 × 1024。每次記錄工作流程、原圖 SHA256、引擎歷史、整體耗時及約兩秒間隔的系統 RAM／顯存觀測。這些取樣數值含主機其他程序的負載，未經過峰值插補。原始 JSON 與圖片存放於本機 `runtime/k01/`。 [驗證入口](../../scripts/verify_krea2_runtime.py)

## RTX 3060 實測結果

2026-12-02（Asia/Taipei）。Windows、RAM 63.94 GiB、RTX 3060 12 GiB、NVIDIA 驅動 616.56。ComfyUI 0.34.0、提交 `15eb748b3ec5f8a0a2d470b7fb280e2d7579f916`、PyTorch `2.14.0+cu130`。引擎啟用預設 DynamicVRAM，兩條非同步卸載串流，主模型、文字編碼器與 VAE 使用 CPU 卸載。GPU 記憶體讀值來自 ComfyUI `/system_stats`。第一張從新引擎啟動後開始，後兩張沿用同一引擎與模型快取。

| 尺寸 | 提交至讀回（秒） | RAM 最高觀測（GiB） | VRAM 最高觀測（GiB） | PNG SHA256 |
| --- | ---: | ---: | ---: | --- |
| 1024 × 1024 | 51.640 | 41.03 | 9.77 | `10d532918f0cbf28ce09c9c959affaef3e0bed0026afaff0d2ed3dbb5427a11a` |
| 1024 × 1280 | 55.188 | 41.47 | 10.39 | `95f9169b4314077dc77bf003aed6b0502722083f1c0849c8545a2c4b0e4094bf` |
| 1280 × 1024 | 55.391 | 40.15 | 10.77 | `d680319f5f8b302f1945e9a48c1ed52c4cf6e3c1459ae0f7f7ead8756b7da2b7` |

三次均完成單張 PNG 並核對實際尺寸。原圖、各次 API workflow、任務 ID、引擎版本、節點與取樣紀錄位於 `runtime/k01/b1fccb39-ed53-435d-93c0-62aa0188db27/`。RTX 4080 的同配置實測排在首輪工作之後。 [補驗待辦](../planning/roadmap.md#conditional-followups)
