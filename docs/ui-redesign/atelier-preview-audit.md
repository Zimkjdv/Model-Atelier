# Model Atelier 介面預覽核對表

[開啟離線預覽](atelier-preview.html) · [正式介面功能保留表](FEATURE-INVENTORY.md)

2026-12-12 提案時核對。第一版是本次設計提案的首稿，與專案既有的 [原始預覽](preview.html) 分開。下列數量與 HTML 內的行號取自改版前的原始碼，正式改版的保留條件與實測結果見[驗收紀錄](ACCEPTANCE.md#atelier-v2)。

掃描 frontend/src 全部 78 個 Vue 單檔元件。每列的三個數字依序為按鈕與連結、輸入與畫布、展開區的模板定義數。全站共 434、247、132 處。迴圈計一次，條件分支分開計算。動態標籤、重複出現的共用元件和執行時可見的項目數會不同。另檢視正式配方清單、導覽、尺寸、評分與狀態判定。

預覽頂欄的「功能核對」可依名稱搜尋，展開元件可查行號、欄位與條件。表內的「已補」指能在 HTML 看到或操作的範例。正式資料、真實提交、檔案驗證、裝置與引擎行為仍以正式平台為準。

## 共用導覽與頁面狀態

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [App](../../frontend/src/App.vue) | 19 / 3 / 0 | 只顯示連線燈和任務數 | 頂欄加入裝置、連線設定，八頁可切換 | 各頁真實路由、瀏覽器返回與重新整理保護 |
| [PageTabs](../../frontend/src/PageTabs.vue) | 1 / 0 / 0 | 基本分頁 | 主要分頁均有入口 | 正式版鍵盤焦點與分頁保存 |
| [UnsavedChangesNotice](../../frontend/src/UnsavedChangesNotice.vue) | 0 / 0 / 0 | 沒有完整的變更保護 | 配方、草稿、模型目錄有取代前確認 | 其他未保存變更、版本衝突和跨頁離開保護 |
| [WorkspaceLoadNotice](../../frontend/src/WorkspaceLoadNotice.vue) | 1 / 0 / 0 | 沒有失敗畫面 | 核對清冊中保留重新載入入口的來源 | 延遲載入失敗和個別頁面重試 |
| [UiIcon](../../frontend/src/UiIcon.vue) | 0 / 0 / 0 | 沿用部分圖形 | 統一線條圖示和文字提示 | 圖形路徑並非全部與舊版相同 |
| [OverflowText](../../frontend/src/OverflowText.vue) | 0 / 0 / 0 | 長字截斷 | 資料列可換行，卡片使用省略與詳情 | 全站長路徑、超長檔名與浮層行為 |

## 簡易創作與畫風控制

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [SimpleCreation](../../frontend/src/SimpleCreation.vue) | 14 / 4 / 3 | 只有四張模型卡，缺模型內配方與兩個風格任務 | 依正式清單載入 16 個起始配方與 2 個畫風任務，列出可用性、編輯、還原、換 Seed 與帶入進階 | 原引擎預檢、清單變更、待辦逐項修復與提交回應 |
| [SimpleExample](../../frontend/src/SimpleExample.vue) | 2 / 0 / 1 | 有範例縮圖，缺實測條件 | 配方詳情顯示歷史觀察與可下載的實測文件 | 原圖開新分頁、網路載入失敗 |
| [SimpleExampleImage](../../frontend/src/SimpleExampleImage.vue) | 0 / 0 / 0 | 內嵌圖片 | 配方預覽與詳情共用圖片 | 正式版圖片延遲讀取與錯誤狀態 |
| [SimpleStyleExample](../../frontend/src/SimpleStyleExample.vue) | 2 / 0 / 1 | 只有實驗頁的 LoRA 比較 | 兩個畫風任務均有對照圖、限制與實測文件 | 影像為 WebP 預覽，無原始像素檔驗證 |
| [TemplateSnapshot](../../frontend/src/TemplateSnapshot.vue) | 0 / 0 / 2 | 缺模板資訊 | 配方詳情與作品生成來源列出對應模板 | 原始提交時的配方雜湊與逐欄修改對照 |

## 進階工作台與設定交換

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [CreationStudio](../../frontend/src/CreationStudio.vue) | 21 / 14 / 13 | 缺模型預設差異、自訂尺寸與保存清單 | 模型預設、取樣設定、草稿、相容性與實測 | 完整模型能力、原引擎選項更新、整理用多素材 |
| [SizePresets](../../frontend/src/SizePresets.vue) | 1 / 0 / 0 | 四種比例 | 比例按鈕與自訂尺寸分開 | 依架構載入的精確尺寸限制 |
| [LoraControls](../../frontend/src/LoraControls.vue) | 5 / 4 / 0 | 只能勾選三個示意模型 | 順序、啟用、模型與 CLIP 強度、移除 | 範例有三個 SDXL 選項，第四槽和實際組合預檢待驗 |
| [PromptConverter](../../frontend/src/PromptConverter.vue) | 9 / 6 / 2 | 固定譯文 | 中文、格式、保留詞、LLM 位址和模型、預覽及套用 | 真實 Ollama、取消等待、失敗與重試 |
| [StudioUtilityBar](../../frontend/src/StudioUtilityBar.vue) | 2 / 0 / 0 | 只有草稿圖示 | 工作台上方的草稿與設定交換、相容性與實測 | 正式版各流程的權限與展開偏好 |
| [TextWorkbenchStatus](../../frontend/src/TextWorkbenchStatus.vue) | 0 / 0 / 0 | 無條件摘要 | 生成與未就緒狀態提示 | 真實缺項數與定位 |
| [TextResultActions](../../frontend/src/TextResultActions.vue) | 3 / 0 / 0 | 匯入與載入藏在不同位置 | 畫布工具與詳情可匯入、開作品庫及套用 | 原任務缺檔與重複匯入處理 |
| [StudioPreview](../../frontend/src/StudioPreview.vue) | 2 / 1 / 0 | 一張主圖和近期縮圖 | 縮放、切換、專注模式及既有結果提示 | 多輸出切換、重讀失敗結果 |
| [ImageInput](../../frontend/src/ImageInput.vue) | 0 / 3 / 0 | 輸入圖片和簡化強度 | 圖片重繪、輸入來源、縮放及強度 | 真實比例、檔案狀態與精度驗證 |
| [AssetChoices](../../frontend/src/AssetChoices.vue) | 3 / 1 / 0 | 只列範例 | 素材選擇與素材庫管理 | 後端游標及跨頁已選原圖 |
| [GenerationAdvice](../../frontend/src/GenerationAdvice.vue) | 1 / 0 / 0 | 沒有驗證提示 | 相容性與實測面板 | 依目前配置動態提供資源建議 |
| [SettingsTransfer](../../frontend/src/SettingsTransfer.vue) | 5 / 2 / 2 | 沒有匯出匯入 | 預覽專用 JSON、讀取、差異確認和套用 | 正式格式、版本及來源驗證 |
| [WorkflowFormatSupport](../../frontend/src/WorkflowFormatSupport.vue) | 1 / 0 / 1 | 沒有支援範圍 | 草稿與設定交換內列限制 | 即時支援矩陣與重新讀取 |
| [SpecializedSettings](../../frontend/src/SpecializedSettings.vue) | 18 / 6 / 2 | 只有一筆通用草稿 | 工作台草稿清單、設定交換與比較入口 | 專用資料格式、專用軸、方案封存與任務重讀 |

## FLUX 與 Krea 2

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [FluxStudio](../../frontend/src/FluxStudio.vue) | 12 / 9 / 5 | 只有模型選擇 | 四元件、精度、編碼器與步數 | 原引擎元件、獨立草稿與實機驗證 |
| [FluxExtensionStudio](../../frontend/src/FluxExtensionStudio.vue) | 9 / 10 / 3 | 附加流程不可選 | PVC LoRA 與 VAE 圖生圖、輸入縮放 | 專用資料契約與實際相容性 |
| [Krea2Studio](../../frontend/src/Krea2Studio.vue) | 7 / 6 / 2 | 單張配方與尺寸 | 固定取樣、三元件、Seed 模式 | 節點預檢、查詢與恢復原請求 |

## 修補、結構與單圖參考

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [InpaintStudio](../../frontend/src/InpaintStudio.vue) | 7 / 18 / 6 | 只有中央遮罩文字 | 修補模式、外擴、羽化、原圖及遮罩編輯 | 舊版 v1 還原、任意遮罩素材、Fooocus 預檢 |
| [MaskEditor](../../frontend/src/MaskEditor.vue) | 9 / 4 / 1 | 沒有畫布工具 | 筆刷、擦除、反相、清除、復原重做、五區、PNG 載入和暫存 | 精確二值化、原寸對齊、快捷鍵與保存衝突 |
| [InpaintBlendPreview](../../frontend/src/InpaintBlendPreview.vue) | 1 / 0 / 0 | 未提供 | 合成遮罩視覺示意 | 實際 CPU 內側羽化結果 |
| [ControlStudio](../../frontend/src/ControlStudio.vue) | 7 / 20 / 5 | 只有圖片及單一強度 | Canny、Pose、Depth、控制模型、閾值和作用區間 | 資料來源與模型配對驗證 |
| [CannyPreview](../../frontend/src/CannyPreview.vue) | 1 / 0 / 2 | 沒有入口 | 結構引導中可查看預覽限制 | 真實 CPU 邊緣運算與來源雜湊 |
| [ControlEdgePreview](../../frontend/src/ControlEdgePreview.vue) | 3 / 0 / 1 | 沒有歷史邊緣圖 | 功能清冊列舊版動作 | 從原引擎保存、下載、更新與重讀邊緣圖 |
| [StructureOutput](../../frontend/src/StructureOutput.vue) | 2 / 0 / 1 | 沒有條件圖 | 功能清冊列舊版動作 | 原任務姿勢與深度條件圖保存下載 |
| [ReferenceStudio](../../frontend/src/ReferenceStudio.vue) | 5 / 17 / 4 | 未區分畫風與角色 | 畫風或角色、強度、起訖、adapter 與編碼器 | 真實元件檢查及專用設定還原 |

## 任務抽屜與歷史

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [TaskDrawer](../../frontend/src/TaskDrawer.vue) | 9 / 0 / 0 | 只列已完成範例 | 未完成及已結束群組、翻頁、重連與匯入 | 即時事件、跨流程原任務與後端分頁 |
| [GenerationPanel](../../frontend/src/GenerationPanel.vue) | 26 / 1 / 4 | 只有模擬進度 | 取消與停止確認、恢復原提交入口、任務資訊 | 原 UUID、錯誤分類、節點失敗、重連及安全停止條件 |
| [JobMeasurements](../../frontend/src/JobMeasurements.vue) | 0 / 0 / 2 | 缺少耗時資料 | 生成與來源中顯示耗時、資源與未知狀態 | 連續取樣、間隔缺口與歷史資料點 |
| [RuntimeSnapshot](../../frontend/src/RuntimeSnapshot.vue) | 0 / 0 / 1 | 沒有來源快照 | 歷史 JSON 與提交資訊分開呈現 | 原工作流雜湊、依賴、裝置與效能快照的完整呈現 |

## 作品庫與來源

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [ArtworkLibrary](../../frontend/src/ArtworkLibrary.vue) | 34 / 8 / 1 | 只有搜尋、收藏、封存與選取 | 排序、分頁、瀑布流、筆記、四項評分、批次 ZIP、匯入 | 原圖、補檔、逐筆停止、重新讀取衝突及修訂版本 |
| [ArtworkComparison](../../frontend/src/ArtworkComparison.vue) | 3 / 0 / 0 | 不能移出個別作品 | 兩至四張比較、評分、移出、清空 | 完整參數差異表與原模型身份核對 |
| [ArtworkSourcesPanel](../../frontend/src/ArtworkSourcesPanel.vue) | 6 / 0 / 2 | 僅簡短參數 | 生成與來源、原始紀錄、工作流程及設定下載 | 實際原任務和完整提交時快照 |
| [ComponentSnapshot](../../frontend/src/ComponentSnapshot.vue) | 1 / 0 / 1 | 未列 FLUX 來源 | 模型資料與組件清單可展開 | 四元件提交時快照 |
| [ControlSnapshot](../../frontend/src/ControlSnapshot.vue) | 1 / 0 / 1 | 未列 ControlNet 來源 | 結構設定與模型庫登記 | 歷史控制模型、前處理與原登記連結 |
| [LoraSnapshot](../../frontend/src/LoraSnapshot.vue) | 2 / 0 / 1 | 只顯示 LoRA 數量 | 有序設定與兩項強度 | 每一項歷史檔案、授權及來源 |
| [ReferenceComponentsSnapshot](../../frontend/src/ReferenceComponentsSnapshot.vue) | 1 / 0 / 1 | 未列參考元件 | 參考設定和元件登記 | adapter 與編碼器提交時識別 |
| [ReferenceSnapshot](../../frontend/src/ReferenceSnapshot.vue) | 4 / 0 / 1 | 缺少前處理資訊 | 來源面板列出素材和設定 | 正規化、處理後檔案、合成遮罩與來源雜湊 |

## 實驗比較

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [ExperimentPlanner](../../frontend/src/ExperimentPlanner.vue) | 5 / 6 / 5 | 只有固定結果 | 比較軸、目標 LoRA、案例選單、參數值與逐組帶入 | 所有固定案例內容、組合上限與合法值驗證 |
| [ExperimentReport](../../frontend/src/ExperimentReport.vue) | 2 / 0 / 0 | 只有示意文字 | 範例觀察與結果 JSON | 多輪任務的原始報告 |
| [ExperimentResults](../../frontend/src/ExperimentResults.vue) | 7 / 0 / 1 | 只顯示兩張範例 | 預覽組別、參數、評分及原任務入口 | 逐次生成關聯、重讀與錯誤恢復 |
| [ExperimentSnapshot](../../frontend/src/ExperimentSnapshot.vue) | 0 / 0 / 1 | 沒有方案來源 | 工作台顯示比較關聯與解除 | 已保存的原方案與變體快照 |
| [SavedExperimentPlans](../../frontend/src/SavedExperimentPlans.vue) | 7 / 4 / 2 | 沒有方案管理 | 保存、重載、封存、還原及 JSON 匯出匯入 | 正式文件驗證、原始位元組保存與套用前完整確認 |

## 參考素材

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [AssetLibrary](../../frontend/src/AssetLibrary.vue) | 24 / 7 / 4 | 只有縮圖和帶入 | 選圖、名稱與用途、格式資訊、封存還原、六種帶入入口 | 正式上傳、版本衝突、正規化及失敗重試 |

## 模型庫與驗證

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [ModelLibrary](../../frontend/src/ModelLibrary.vue) | 18 / 10 / 4 | 只有卡片及套用 | 五分類、搜尋、篩選、清單、偏好與登記 | 真實同步、引擎來源與缺失狀態 |
| [ModelValidation](../../frontend/src/ModelValidation.vue) | 2 / 0 / 1 | 沒有工作流程實測 | 專案驗證紀錄可展開 | 依所選檔案與版本自動匹配及重讀 |
| [LoraValidation](../../frontend/src/LoraValidation.vue) | 2 / 0 / 1 | 沒有單項驗證紀錄 | 歷史 LoRA 組合條件 | 即時匹配與外部證據開啟 |
| [StackValidation](../../frontend/src/StackValidation.vue) | 2 / 0 / 1 | 沒有有序實測 | 有序組合紀錄與品質觀察 | 目前清單的逐項匹配 |
| [ControlLibrary](../../frontend/src/ControlLibrary.vue) | 8 / 11 / 3 | 沒有類型與登記 | 結構控制登記資料、來源和授權 | 原引擎同步與有效性檢查 |
| [LoraLibrary](../../frontend/src/LoraLibrary.vue) | 10 / 11 / 4 | 沒有相容性比較 | LoRA 登記、驗證入口與帶入工作台 | 選定 Checkpoint 即時計算相容性 |
| [ReferenceLibrary](../../frontend/src/ReferenceLibrary.vue) | 4 / 0 / 1 | 只有參考卡片 | 元件詳情、來源與 SHA256 | 真實元件狀態與外部條款操作 |
| [ReferenceComponents](../../frontend/src/ReferenceComponents.vue) | 3 / 10 / 1 | 沒有登記表單 | 元件家族、架構、版本、大小與授權欄位 | 角色與家族組合驗證 |
| [FluxComponentLibrary](../../frontend/src/FluxComponentLibrary.vue) | 7 / 9 / 2 | 只有四元件名稱 | 精度、大小、來源、SHA256 與登記表單 | 真實清單、存檔與來源核對 |
| [FluxPlan](../../frontend/src/FluxPlan.vue) | 5 / 0 / 1 | 沒有接入資訊 | 接入準備中列出固定修訂與本機預期資訊 | 安裝預檢、下載條件與本機權重驗檔 |

## 訓練工作區

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [TrainingControl](../../frontend/src/TrainingControl.vue) | 21 / 14 / 9 | 以文字說明取代操作 | 準備、開始、停止、續訓、原請求、產物及固定比較入口 | 真實執行互斥、日誌、收據、安裝與回登 |
| [TrainingDatasets](../../frontend/src/TrainingDatasets.vue) | 13 / 19 / 6 | 只有描述與確認 | 資料集、來源、角色、群組、用途、保存版本與匯出流程 | T02 讀取、版本驗證、真實清單與訓練包 |
| [TrainingReport](../../frontend/src/TrainingReport.vue) | 2 / 2 / 0 | 沒有報告 | 選擇 run、日誌選項、預覽和下載同一份示意資料 | 讀取真實歷史紀錄 |
| [TrainingReviewNavigator](../../frontend/src/TrainingReviewNavigator.vue) | 8 / 4 / 3 | 只有五張縮圖 | 搜尋、用途、待補、缺項定位、隱藏最終評估圖 | 缺項分類、資料集層級問題與多頁清單 |
| [TrainingWorkspace](../../frontend/src/TrainingWorkspace.vue) | 2 / 0 / 0 | 後三階段只有說明 | 四階段及歷史報告 | 完整離頁保護與實際狀態串接 |

## 系統資訊

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [SystemWorkspace](../../frontend/src/SystemWorkspace.vue) | 7 / 0 / 1 | 摘要缺主機名稱、版本與待處理狀態 | 健康結論、三卡、四分頁、注意項目及時間來源 | 主機資料更新、多 GPU、過期及部分失敗 |
| [EngineEnvironment](../../frontend/src/EngineEnvironment.vue) | 1 / 0 / 2 | 僅名稱與連線 | 版本、位址、執行裝置、來源與狀態 | 即時回報、警告與遠端引擎差異 |
| [EnvironmentDevices](../../frontend/src/EnvironmentDevices.vue) | 0 / 0 / 1 | 只有記憶體摘要 | 裝置名稱、可用顯存及 Torch 欄位 | 多裝置、記憶體詳情與警告 |
| [StorageOverview](../../frontend/src/StorageOverview.vue) | 2 / 0 / 2 | 只有使用率 | 可用容量、磁碟、目錄、快照及開啟入口 | 多磁碟、不可讀、低容量、實際開啟資料夾 |
| [StorageCategories](../../frontend/src/StorageCategories.vue) | 3 / 0 / 2 | 範例容量直接當成已知 | 未掃描狀態、開始、取消、更新與計量說明 | 過期值、部分成功、不可統計的各種情境 |
| [LocalEnvironmentCheck](../../frontend/src/LocalEnvironmentCheck.vue) | 1 / 0 / 1 | 缺少檢查入口 | 未檢查、明確檢查與結果 | 執行 Python、逾時與實際警告 |
| [DeploymentStatus](../../frontend/src/DeploymentStatus.vue) | 1 / 0 / 0 | 沒有存取資訊 | 部署、資料角色、選定引擎與更新 | 容器模式與外部引擎存取邊界 |

## 設定與診斷

| 正式元件 | 定義數 | 第一版的情況 | 已補入預覽 | 仍有差異或未驗證 |
| --- | --- | --- | --- | --- |
| [DiagnosticsPanel](../../frontend/src/DiagnosticsPanel.vue) | 3 / 2 / 0 | 只有系統資訊連結 | 唯讀檢查、兩類 UUID、預覽和下載 | 真正的服務診斷與敏感欄位處理 |
| [LocalModelPaths](../../frontend/src/LocalModelPaths.vue) | 4 / 1 / 1 | 只有固定清單 | 額外路徑、最多八個、保存、重讀與捨棄確認 | 多磁碟實際狀態、版本衝突與重啟確認 |
