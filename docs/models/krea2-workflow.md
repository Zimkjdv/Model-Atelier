# Krea 2 Turbo 文生圖

`krea2-turbo-text2image-v1` 將固定 Turbo FP8 scaled、Qwen3-VL FP8 scaled 文字編碼器及 Qwen Image VAE 接入平台。可選 1024 × 1024、1024 × 1280、1280 × 1024，固定單張、8 步、CFG 1、Euler／simple。提示詞原文直接編碼，seed 使用十進位字串。 [實機基線與權重清冊](../validation/krea2-runtime-20261202.md)

在「創作工作台」的「簡易創作」中，選擇「Krea 2 Turbo」起始配方。引擎確認三個必要元件與節點後，可載入「窗光下的靜物攝影」、編輯描述、切換比例並生成。可直接存入作品庫，或用「帶到進階工作台」帶入同一組描述、尺寸與 seed。配方來源與調整紀錄隨任務及作品保存。

進階工作台的簡潔模式可從模型卡切換到「Krea 2 Turbo」，完整模式可從架構列切換。簡潔模式以圖形按鈕列出流程支援的尺寸，並顯示固定取樣設定。缺少元件或無法確認目前引擎時仍能編輯草稿，生成會暫停開放。補齊元件後按「重新檢查」。

左側編輯提示詞、比例與 seed，欄底顯示生成狀態。右側保留上一張成圖直到新圖可顯示，下方顯示實際像素尺寸及成圖的 seed，可沿用該張的設定或匯入作品庫。從作品庫的「載入創作設定」可回到 Krea 2 表單。 [K03 交付紀錄](../history/changelog.md#k03)

| 方法／路徑 | 用途 |
| --- | --- |
| GET `/api/krea2/workflow` | 讀取固定模型、採樣設定及尺寸 |
| GET `/api/krea2/readiness` | 檢查目前引擎回報的固定元件及節點定義 |
| GET／POST `/api/krea2/drafts` | 讀取與建立 Krea 2 草稿 |
| PUT `/api/krea2/drafts/{id}` | 用 revision 更新草稿，衝突回傳 409 |
| POST `/api/krea2/generate` | 依表單及 request_id 提交生成 |
| GET `/api/krea2/jobs/{id}/creation-settings` | 讀取終止任務的完整設定與元件快照 |
| GET `/api/krea2/artworks/{id}/creation-settings` | 離線讀取作品的完整設定與元件快照 |

表單包含 `engine_url`、`prompt`、`seed`、`width`、`height`，可保存草稿標題。提交使用原引擎即時節點定義核對元件檔名、節點介面及參數。工作流程與來源清冊快照隨任務保存並帶入作品。`expected_sha256` 記錄來源清冊指紋，引擎 API 預檢確認檔名與介面，本機完整驗檔可使用 K01 驗證程式。

提交回應不明時，保留原 UUID 及工作流程。查詢原任務或用相同 UUID 讀回提交紀錄。任務進度、圖片、匯入和原工作流程下載沿用平台端點。讀取草稿、載入設定以及匯入已完成輸出均不會建立生成任務。 [任務 API 和生命週期](../development/frontend-api.md) · [作品庫](../features/artwork-library.md)
