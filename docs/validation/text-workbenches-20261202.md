# K05 · FLUX 與 SDXL 文生圖桌面試用

在 1440 × 900 的 Edge Chromium，先完成 FLUX Schnell，再完成 Checkpoint／SDXL。兩組共用 K2 試行的設定欄捲動、生成按鈕旁任務狀態及成圖操作。新任務進行期間保留已完成作品，成圖就緒後回到預覽頂端。各模型仍用原表單與後端預檢。[K2 試用](krea2-desktop-20261202.md)

| 模型 | RTX 3060 驗收配置 | 已核對 |
| --- | --- | --- |
| FLUX.1 Schnell | 固定四元件、4 步、主模型 FP8 e4m3fn、CPU 編碼器 | 載入草稿核對四元件及 seed，生成兩張 448 × 576、一張 576 × 448，從作品庫還原第一張。完成圖和生成按鈕同時可見。 |
| Animagine XL 4.0 Opt | 4 步、LCM／sgm_uniform、LCM LoRA → IKEA LoRA | 載入草稿核對 checkpoint、負面提示詞及兩個 LoRA 的順序和強度。生成兩張 448 × 576、一張 576 × 448，從成圖及作品庫核對完整設定。 |

兩組都在相同題材用精確 seed `1737042383576606439`，第二張只改光線描述，第三張改為橫幅。從工作台匯入首張後，在作品庫完成跨模型並排比較。此輪確認操作與保存，兩組尺寸與參數依本次案例記錄。18 項隔離瀏覽器回歸通過，含 K2、FLUX 擴充、SDXL、畫布及既有桌面配置。

FLUX 作品 ID 為 `a9c4f0c1-f4b5-57ef-bd8b-bdb8827b63b0`，SDXL 為 `a94f1a82-c653-521b-ac9d-688de64d462d`。任務、草稿、作品與瀏覽器截圖保存在 `runtime/k05-live-1796164330171/`，包括 `flux-full-preview.png`、`sdxl-landscape.png` 和 `comparison.png`。
