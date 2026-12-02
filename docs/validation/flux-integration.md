# FLUX 整合驗收：2026-10-05

本輪完成三項，每項測試、commit、push 後才開始下一項：分離元件庫（307 項測試）、專用安全工作流程（318 項）、創作頁與作品還原（319 項）。最終 318 通過、1 項既有 Windows symlink 權限限制跳過；Vue 型別檢查與正式建置通過。

<a id="source-selection"></a>

## 2026-10-04 · 固定來源選型與磁碟預檢

第一個本地 FLUX 接入目標選 BFL 原始 BF16 `FLUX.1 [schnell]`，配合獨立 VAE、CLIP-L 與 T5-XXL FP8 scaled。當時模型卡標示 Apache-2.0，描述 1～4 步蒸餾及 CPU 卸載範例，權重須先用帳號確認存取條件。ComfyUI 的分離元件範例也列出 T5 FP8 scaled 與主模型載入 FP8 的節省記憶體選項，因此保留 BFL 原始主模型檔、選用較小的 T5，將執行精度、卸載、資源和品質留待實測。 [當時採用的 BFL 模型卡](https://huggingface.co/black-forest-labs/FLUX.1-schnell) · [ComfyUI FLUX 範例](https://comfyanonymous.github.io/ComfyUI_examples/flux/) · [硬體選型補充](../models/flux-rtx3060-planning.md)

| 元件 | 固定來源修訂 | 檔案大小 bytes | 受管理目錄 |
| --- | --- | --- | --- |
| `flux1-schnell.safetensors` | BFL `741f7c3ce8b383c54771c7003378a50191e9efe9` | 23,782,506,688 | `models/diffusion_models` |
| `ae.safetensors` | BFL 同上 | 335,304,388 | `models/vae` |
| `clip_l.safetensors` | comfyanonymous `6af2a98e3f615bdfa612fbd85da93d1ed5f69ef5` | 246,144,152 | `models/text_encoders` |
| `t5xxl_fp8_e4m3fn_scaled.safetensors` | comfyanonymous 同上 | 5,157,348,688 | `models/text_encoders` |

大小、修訂與 SHA256 當時取自 Hugging Face metadata，尚未下載並完整核對。編碼器為 ComfyUI 範例引用的整合來源，該來源的 Apache-2.0 標記與上游條款分別查核。 [固定清冊](../../models/flux1-schnell-plan.json) · [編碼器來源](https://huggingface.co/comfyanonymous/flux_text_encoders) · [後續逐元件查核](../models/flux-component-licenses.md)

四份權重合計 29,521,303,916 bytes（27.49 GiB），另每個磁碟區預留 2 GiB。2026-10-04 預檢同一 C 磁碟區約剩 6.82 GiB，低於約 29.49 GiB 的完整預算。使用當時的 ComfyUI 核對標準目錄，額外路徑、實際 loader 與 GPU 用量留待後續驗收。

唯讀預檢階段共 300 項後端測試，299 項通過、1 項沿用 Windows 權限跳過，Vue 型別、正式建置與本機瀏覽器也通過。引擎離線仍可查看固定版本及磁碟預算，測試未新增任務、草稿或作品。2026-10-05 完成下列專用流程整合時，安裝與 GPU 出圖仍待實驗。2026-10-25 的後續 F01 才完成四份下載及完整 SHA256。 [現行安裝與預檢操作](../models/flux-installation.md) · [F01 安裝紀錄](flux-installation-20261025.md)

## 真實引擎：唯讀介面與缺模型拒絕

- 本機 RTX 3060、ComfyUI 0.34.0、PyTorch 2.14.0+cu130。未載入 FLUX 權重。
- 取得八種必要原生節點定義，核對輸入類型、數值範圍與輸出。SaveImage 新版輸出 IMAGE，舊版空輸出也保留相容。
- 主模型與編碼器清單為空，VAE 只有 pixel_space。只在記憶體中替换清單名稱做 schema 檢查；未建立假模型檔案。
- 使用隔離暫存資料庫，真實缺主模型提交回傳 422、任務保存 failed；上游 POST 次數為 0。
- 證據：忽略目錄 `runtime/flux-live-nodes-20261005.json`、`runtime/flux-live-missing-20261005.json`。

## 隔離瀏覽器：整合流程

8001 測試服務與模擬引擎，共用正式程式碼、使用獨立 SQLite 與測試图片；沒有使用真實 FLUX 模型。

- 草稿保存與重載，seed `18446744073709551615` 完整保留；跨 Checkpoint／FLUX 切換保留各自內容，未保存載入保護通過。
- JSON 預覽／匯出由後端文字保留精確 seed，保存與匯出期間任務數為 0。
- 明確生成只送一次 /prompt；原任務歷史確認完成，匯入一件模擬作品，作品自動還原至 FLUX 專用表單。
- 元件庫版本與來源可編輯；空版本顯示未知。改為新版本後，原任務／作品仍保留四元件舊版本快照。
- 模擬離線同步保留上次完整清單；第二個生成請求被派送前阻擋並保存 failed，上游總 POST 仍只有 1。
- 最後隔離資料為 2 個任務（completed、failed）、1 件作品、1 份 FLUX 草稿。正式資料維持 5 個任務、3 件作品、0 份草稿。
- 最終頁面沒有水平溢出。證據：`runtime/flux-browser-20261005.json`、`runtime/flux-studio-ui-20261005.jpg`；驗收後停止測試服務並清理隔離資料目錄，保留報告與截圖。

內建瀏覽器未提供可讀取的下載完成事件；已驗證匯出成功提示、JSON 預覽與後端原始字串的精確 seed，未以下載事件宣稱檔案落盤驗收。全套測試曾遇一次既有跨程序報告路徑測試失敗，單獨及整套重跑均通過；未修改該測試。

## 尚未驗證

本輪磁碟可用約 6.3 GiB，固定四元件加預留預算需約 29.49 GiB。未下載權重，也未將模擬成功、清單存在或介面檢查當作 GPU 驗收。FLUX CUDA 出圖、真實品質、各精度／卸載、OOM、實測資源、LoRA／參考圖與 RTX 4080 驗收仍保留 ROADMAP 待辦。
