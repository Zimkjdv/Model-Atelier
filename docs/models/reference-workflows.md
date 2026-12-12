# 參考素材與流程

素材庫支援 PNG／JPEG／WebP 單張圖片，最多 20 MiB、1600 萬像素。上傳後校正 EXIF 方向、轉 RGBA、移除中繼資料並保存 PNG；紀錄原始內容 SHA256、格式、尺寸、前處理版本及 Pillow 版本。平台未保存原始檔，請自行保留。舊素材未記錄的版本保持未知，不以目前版本回填。

用途分為「未指定、視覺風格、角色外觀、構圖」，僅供管理與篩選。用途不等於影像條件控制，也不承諾重現畫風或角色。素材編輯帶修訂號防止跨視窗覆寫；既有不帶修訂號的 API 客戶端仍相容。

`GET /api/reference-workflows` 回傳各流程的圖片數量、架構、輸入需求與是否已實作。文生圖不套用圖片；Checkpoint 圖生圖已實作後端，需明確登記 SD 1.x／SDXL 架構與一張未封存的素材。Checkpoint 局部編輯已提供獨立工作台及原圖／遮罩雙輸入流程，Pony／Animagine 在 RTX 3060 的固定條件通過，修補品質仍有接縫限制；見 [局部編輯說明](../features/inpainting.md)。[Canny 結構參考](../features/controlnet.md) 已提供 v1／v2 專用流程，v2 可保存同次原邊緣；[畫風／角色 adapter](ipadapter-reference.md) 已提供 SDXL 單張專用工作台，畫風與外觀模式分開；不代表訓練或身份鎖定。

`GET /api/assets/{id}/usage` 提供引用素材的草稿、任務、作品及已保存比較方案 ID。素材封存與引用檢查在同一 SQLite 寫入交易執行：草稿引用需先移除並保存；任務／作品／已保存比較方案引用的素材不可封存，以保留來源與重建能力；封存方案仍保留素材引用。方案保存與素材封存共用 SQLite 寫入交易，見[保存方案說明](../features/experiment-plans.md#storage-and-import)。仍可更新名稱與用途。平台沒有素材永久刪除 API。

FLUX VAE 圖生圖草稿也列在 `usage` 的 `drafts`。封存仍被引用的素材會收到 HTTP 409。要封存原素材，先在草稿選另一張未封存的圖並保存。若素材在修正前已被封存，可先還原素材再繼續使用原草稿。

## 簡潔模式選圖與重繪

點輸入卡的「更換」可依名稱、用途和頁次找圖，也能前往素材庫上傳。確認時會重新核對素材版本與原圖。取消或核對失敗會保留原選取。切換近期成圖只改變結果預覽。

- Checkpoint 圖片重繪可拖曳強度或直接輸入百分比，62.5% 對應 `denoise=0.625`。「還原」只重設強度，預設 100%，受目前引擎回報的範圍限制。在「圖片重繪設定」比較等比補白與拉伸，按「套用設定」才更改縮放。
- [局部修補](../features/inpainting.md)可從原圖旁編輯遮罩、查看合成，分別調整外擴與內側羽化（各 0 至 64 個輸出像素）。換圖前若有未保存筆畫，取消更換可保留筆畫。
- [結構引導](../features/controlnet.md)的控制強度須大於 0 且不超過 10。Canny 可手動預覽 CPU 邊緣，[Pose 與 Depth](../features/structure-reference.md)顯示來源圖，實際條件圖由引擎建立。
- [畫風與角色外觀參考](ipadapter-reference.md)在選圖卡旁切換目的並調整權重（0 至 2）。元件和作用起訖在進階設定。

## FLUX VAE 圖生圖

簡潔模式可從原圖旁調整強度和縮放。強度使用原始數值，至少 0.05 且小於 1。

在素材庫展開「素材篩選、整理與流程能力」→「參考流程的輸入需求與支援能力」，選「前往 FLUX VAE 圖生圖」。也可以從創作工作台選 FLUX.1 [schnell] →「FLUX LoRA／圖生圖」→「VAE 圖生圖（構圖重繪）」。

`flux1-schnell-image2image-v1` 使用一張未封存的本機素材，依等比補白或拉伸後以 VAE 編碼，再依重繪強度調整構圖。需登記固定 Schnell 主模型、CLIP-L、T5 與 VAE 的版本及 SHA256，配置固定為 512×512、4 步、FP8 e4m3fn、CPU 編碼器。FLUX 的 Redux、IP-Adapter、畫風與角色參考尚未整合。 [固定配置與操作](flux-extensions.md#從介面操作)

## Checkpoint 圖生圖 API

`POST /api/generate` 使用原有取樣欄位，加上 `workflow_mode: "image2image"`、`image_asset_id`、僅包含該 ID 的 `reference_ids`，以及 `reference_resize: "fit" | "stretch"`。仍需持久 UUID `request_id`。草稿可保存這些欄位；舊草稿預設文生圖。

- `fit`：先將透明區域合成到白底，以 LANCZOS 等比縮放、置中並補白；`stretch`：白底合成後拉伸至指定寬高，可能改變比例。尺寸為 64～8192、8 的倍數，前處理輸出最多 1600 萬像素。
- 保存原素材 SHA256、名稱、用途、正規化紀錄；另凍結圖生圖前處理版本、Pillow 版本、尺寸、縮放、白底及處理後 PNG 雜湊。處理後 PNG 保存在 `data/job_inputs/{job_id}.png`。
- 以 `LoadImage` → `VAEEncode` 取代空 latent；其餘 checkpoint、最多四個有序 LoRA、提示詞、KSampler、解碼與輸出路徑保持明確連接。`denoise` 越低通常越保留輸入，越高改動越多；不等於 adapter 的獨立風格強度。
- 任務保留完整 JSON，先檢查模型、KSampler、LoRA 與 LoadImage／VAEEncode 介面，再上傳至原引擎 `input/model_atelier/{job_id}/reference.png`。不接受使用者傳入引擎檔名、不覆寫檔案；僅接受完全匹配的上傳回執。上傳回執確認位置，不是遠端內容雜湊驗證；實機驗收另透過 `/view` 核對內容。
- 生成僅提交一次，使用原有歷史、進度、精確取消與停止 API。上傳不確定則記錄失敗、不提交生成；`/prompt` 不確定則保留 unknown、只查詢。重送相同 ID 回傳原紀錄，不重新上傳；相同 ID 改動素材／設定回傳 409。
- 任務與作品都保留不可回填的來源快照，完整模板才能還原。已終止圖生圖任務可使用 `/api/jobs/{id}/creation-settings`，作品使用既有設定 API；還原不自動生成。`/api/jobs/{id}/reference-image` 可預覽保存的處理後輸入。

Pony 圖生圖的 RTX 3060 實機紀錄見 [驗收說明](../validation/checkpoint-image2image-rtx3060.md)。SD 1.x 與其他 checkpoint、參考圖加 LoRA、風格品質及 RTX 4080 仍未實機驗證。

## 在工作台操作

1. 在「參考素材」上傳圖片，可編輯名稱與用途。
2. 在「創作工作台」選擇 Checkpoint／SDXL，將「Checkpoint 工作流程」改為「圖生圖 · 單張輸入」。模型需登記 SD 1.x 或 SDXL。
3. 選擇一張輸入圖片、輸出尺寸與縮放方式，調整提示詞、改動幅度（Denoise）及取樣參數。選擇圖片會把草稿參考關聯替換為該單張素材；縮放示意不等於實際前處理結果。切換流程保留提示詞與取樣參數，不自動套用文生圖預設。
4. 「保存草稿」只寫入本機；「生成圖片」才上傳處理後輸入並提交任務。缺圖片、已封存、未知模型架構、引擎離線或能力快照過期時會顯示阻擋原因。
5. 任務完成後前往作品庫匯入，可在預覽中查看來源素材、前處理版本、SHA256 及保存的處理後輸入。已終止圖生圖任務或作品可載入為新草稿；未保存內容需先選擇保留或捨棄，載入不會自動生成。

文生圖的素材選取仍只供草稿記錄，生成前需取消選取。畫風／角色 adapter 需切換專用工作台並選擇匹配編碼器及 adapter；Canny 需切換專用工作台並選擇控制模型，不由素材用途標籤啟用。局部編輯需切換專用工作台並明確保存及選擇遮罩，不由素材用途自動啟動。
