# T03 獨立訓練與運算協調

T06 已提供[網頁操作](workspace.md#t06-本機訓練與產物)：T05 封存出口、明確準備／開始／停止／新 run 續訓、狀態及 T04 產物回登。環境安裝仍使用下列 CLI，容器不提供訓練；網頁不自動開始或停止其他服務。

2026-10-26：新增 [E04 RTX 4080 512／1024 合成訓練資源驗收](../validation/hardware-resources-20261026.md)，各完成 3 更新、產物／完整狀態及資源釋放。worker 明確使用 UTF-8 日誌，修復隔離 `-I` 忽略環境編碼而在 CP950 主機列印日文失敗的問題；沒有作者圖品質認列。

2026-10-25：獨立環境、明確 run／停止／續訓及生成互斥介面已建立；技術驗收見 [RTX 3060 紀錄](../validation/training-runtime-20261025.md)。T03 已先 commit／push，再完成 [T04 回登與評估流程](artifacts.md)；作者品質仍未認列。

沿用 T02 的 sd-scripts `11d8cedd0c67b93a10f8b2d75f43554f6f12c794`，在 `runtime/training/sd-scripts` 與 `runtime/training/.venv` 安裝，平台與 ComfyUI 的 Python 不安裝 trainer 依賴。Windows x64／Python 3.12／CUDA 13.0 的精確版本位於 `training/requirements-win-py312.lock.txt`；來源及兩份 tokenizer 的固定修訂、大小與 hash 位於 `training/environment.json`。訓練使用離線 tokenizer，不於執行期間下載檔案。

`python -m scripts.training_environment` 唯讀檢查版本、依賴、乾淨 trainer 來源及快取；加 `--install` 才明確建立獨立環境。這只是環境檢查，不代表 GPU 訓練通過。

## 運算使用規則

訓練及本專案對本機引擎的新 prompt dispatch 共用跨程序 OS lease，沿用既有 DataLease 的鎖定實作。本機範圍為 loopback 引擎，遠端引擎不占用本機 lease。原 UUID 恢復先於檢查，已提交任務仍可查詢，禁止因訓練忙碌而重送。

訓練 worker 取得獨占 lease 後，仍須確認受管理的 ComfyUI 8188 已停止，才可載入 GPU 模型。程式不自動結束既有引擎或任務，使用者需先完成工作再停止引擎。其他軟體、直接啟動的引擎及其他 checkout 不受此專案的協定控制；不能宣稱鎖定整張顯卡或隔離其他 GPU 程序。worker 持有 lease 直到程序結束，避免控制端中斷卻過早放行生成。

## Run 契約

- 使用 T02 已封存且資料檢查通過的 bundle；複製 train PNG／caption 到新 run 的工作副本，快取只寫副本，原封存包不變。
- 僅支援已固定 Animagine SDXL 基底與 UNet LoRA；基底大小／hash、資料清單／封存 hash、完整設定、環境與工具版本先凍結。輸出皆為新的 UUID 目錄，不覆寫舊 run。
- 設定範圍先限單 GPU、batch 1、512／1024、rank 4／8／16、fp16、AdamW、SDPA、梯度檢查點、latent／文字編碼快取；步數、seed、learning rate 與保存頻率明確記錄。不接受任意命令或額外 trainer flags。
- 訓練、停止要求、已停止／失敗／完成分開記錄。停止只作用於原 run；worker 在步驟起點讀取停止要求，之後確認程序結束才表示資源已釋放。
- 只有 `Accelerator.save_state` 完整返回後才封存 optimizer／scheduler／RNG／step 狀態，失敗中途的半份目錄不可恢復。恢復使用新的 run UUID，核對原設定及完整 checkpoint hash，不自動重試或改寫原 run。固定上游會重設步數，整合層因此載入完整狀態後，明確執行剩餘更新數並將保存步數換回全程步數，最終 state 必須到達原預算才算完成；資料載入順序不保證與未中斷訓練逐位元一致。
- 資源紀錄區分 PyTorch 訓練程序的 allocator 高水位、整卡觀察值及程序 RAM；未知保持未知，512 合成 smoke 不代表 1024 畫風訓練需求或 RTX 4080 驗收。

<a id="training-timing"></a>

## 訓練分段計時

新 run 保存 `prepare-timing.json` 與 `worker-timing.json`，兩份各用 `perf_counter()` 及各自的時間起點。Worker 資源取樣沿用 worker 計時的起點。Prepare 總時間從解析請求前到保存準備計時前，包含環境、基底 SHA256、封存包驗證、train 工作區複製與驗證，以及有續訓時的 checkpoint 檢查與複製。Worker 總時間從讀完啟動 manifest 與狀態後，到結束資源採樣，包含第二次環境及基底驗證、trainer 載入、模型與快取、訓練、保存及最終產物驗證。程序啟動、分段紀錄本身的寫入與結束後回收不在這兩個計時範圍。未單獨埋點的等待與整合工作仍會計入各自的總時間。

`stages` 的起訖是相對於該紀錄起點的秒數。`elapsed_seconds` 加總該階段各段實測區間。首段起點到末段終點之間可能另有存檔或等待。每段保留前 16 筆樣本並累計全部區間。`not_reached` 表示已寫出紀錄但未到該階段，起訖與秒數為 null。進入後失敗的區間標記 `interrupted`。舊 run 或程序強制結束而缺檔時，報告對應的整份計時為 null。

「首次更新」指該 worker 第一次更新嘗試，續訓也會重新量測。穩態從後續 step hook 起算，到訓練器完成 optimizer／scheduler 並同步 CUDA 為止，涵蓋 forward、backward 和更新，排除取批前等待、首步及 checkpoint 保存。報告分開列訓練器走過的步數和 FP16 未被略過的有效更新。穩態每有效步秒數為穩態量測區間總和除以穩態有效更新數，略過更新花的時間仍計入分子，沒有有效更新時為 null。latent 階段量 dataset 快取呼叫，VAE 搬移等步驟計入 worker 總時間。Checkpoint 權重與 accelerator 狀態分開計時，狀態時間包含 hash 與回執封存。

Prepare 列出複製的 train 圖片及 caption bytes，worker 列出已封存 checkpoint 狀態的累計 bytes，並在正常完成時列出已驗證的頂層 safetensors 總 bytes。資源峰值保留各來源及測量範圍。離線報告可讀取這些欄位。 [工作區下載方式](workspace.md#t08-訓練報告) · [O21 實測與恢復驗收](../history/changelog.md#o21)

## 操作

在根目錄使用平台的 Python 執行控制端；只有獨立 worker 載入 Torch。首次安裝需網路與足夠磁碟，之後訓練離線執行。請先重新啟動平台，讓新生成入口套用資源協調。

```powershell
.\.venv\Scripts\python.exe -m scripts.training_environment --install
.\.venv\Scripts\python.exe -m scripts.training_environment
# 可選：建立自己的新技術測試資料包（不能覆寫）。不是作者畫風資料。
.\.venv\Scripts\python.exe -m scripts.training_fixture --output runtime/training/my-technical-check
.\.venv\Scripts\python.exe -m scripts.training_run prepare --config runtime/training/my-technical-check/config.json
# 使用 prepare 返回的 UUID；先完成現有工作並停止受管理的 ComfyUI。
.\.venv\Scripts\python.exe -m scripts.training_run run --run-id <UUID>
# 另一個終端可查詢／要求停止；停止在下一個訓練步驟起點生效。
.\.venv\Scripts\python.exe -m scripts.training_run status --run-id <UUID>
.\.venv\Scripts\python.exe -m scripts.training_run stop --run-id <UUID>
# status 確認 resources_released 後，選 checkpoints 中已完整封存的 step-N。
.\.venv\Scripts\python.exe -m scripts.training_run resume --run-id <UUID> --checkpoint step-1
# resume 只建立新 UUID，還要明確 run 才開始。結束後自行恢復原引擎。
```

`runtime/training/runs/<UUID>` 保存 manifest／SHA、狀態、完整 CLI、日誌、資源、產物 hash 及 checkpoint receipt。`prepared` 只是凍結設定；`completed` 仍須確認 `resources_released=true`，才代表 worker 與租約皆結束。沒有同名重跑或自動重試。建立中斷留下未封存目錄時，保留診斷並準備新 UUID；不嘗試把半份資料當成功 run。

原始 checkpoint／權重／環境及資料不進 Git；備份時保存整個 run、原 bundle、固定基底及環境 profile，不能只複製 LoRA 而遺失訓練來源。安裝工具拒絕覆寫被修改的 trainer 或 tokenizer，請另行檢查差異。

## 圖片與品質提醒

2026-11-14 的 T02 已封存畫風 8 張、角色 4 張供本機試訓，畫風路徑已完成首次 32 步驗證。原圖的 `provenance.source_url` 可選填，用於連回已核對的原始作品頁或發布貼文。資料出口依 caption、用途紀錄與適用的角色欄位等條件判定。T04 的品質比較另需核對獨立評估圖與曝光紀錄。 [T02 試訓資料包](../history/changelog.md#t02-author-review-20261114) · [畫風試訓結果](../history/changelog.md#t03-style-pilot-20261114)
