# UX20 桌面流程回歸 · 2026-12-13

[Roadmap](../../planning/roadmap.md#ux20) · [UX15 的 46 筆逐項回填](../../ui-redesign/ux15-preview-audit.md) · [三欄畫面對照](compare.html) · [量測紀錄](matrix.json) · [通過案例](cases.json)

## UX20-01 · 20 組情境與 240 個正式版首屏

Windows Chrome 操作 Vue 正式建置，以 `1aa37d2` 為基準加上本次修改。沿用 [UX14 八頁](../../../frontend/tests/workspace-ux14.spec.ts)的 96 種組合，新增 [12 組創作流程](../../../frontend/tests/ux20.spec.ts)共 144 種。每組都切換 1280 × 800、1440 × 900、1920 × 1080，簡潔／完整模式和深／淺主題。Checkpoint 文字只計一次。額外的三個素材視窗不計入首屏。

[共用量測](../../../frontend/tests/desktop-capture.ts)等待字型與可見圖片解碼，回到首屏後截圖。240 個畫面的頁面水平溢出均為 0，指定主區塊中心均可命中，axe 的 WCAG 2 A、AA 與 2.1 AA 自動規則未回報違規。13 組創作共 156 個畫面均確認生成鈕在視窗內且中心沒有遮擋。生成鈕是否可按仍依表單及元件檢查決定。

三版對照採用 1440 × 900 深色，V3 和正式版切至簡潔。使用原預覽的「海風與暮色」與同一組近期圖片，輸入圖為「夏日花園」。正式版把花園上傳至隔離素材庫，模型與來源的真實限制仍會顯示。工作台保留未存提示詞，維持初始展開狀態，局部修補及結構切至生成結果。簡易創作載入對應配方。管理頁保留正式版空資料或少量資料的狀態，與預覽示意資料的差別列在下表。

| 情境與起點 | V2 | V3 | 正式版 | 差異與原因 |
| --- | --- | --- | --- | --- |
| **Checkpoint 文字創作**　Animagine XL 4.0 Opt，16:9，Seed 284718635。 | [原圖](screens/v2-studio.jpg) | [原圖](screens/v3-studio.jpg) | [原圖](screens/studio-1440-essential-dark.jpg) | 模型卡可開啟預設差異，取樣與比例同屬工作台表單。 |
| **圖片重繪**　SDXL，夏日花園，等比例補白，60%。 | [原圖](screens/v2-repaint.jpg) | [原圖](screens/v3-repaint.jpg) | [原圖](screens/repaint-1440-essential-dark.jpg) | 強度可精確輸入，設定另列透明區處理與套用。左側尺寸是目標輸出，右側顯示原圖像素。 |
| **局部修補**　SDXL，夏日花園，已保存中央遮罩。 | [原圖](screens/v2-inpaint.jpg) | [原圖](screens/v3-inpaint.jpg) | [原圖](screens/inpaint-1440-essential-dark.jpg) | 先保存與來源同尺寸的遮罩再切到生成結果。保留外擴、羽化與編輯階段，預覽只示意筆畫。 |
| **結構引導**　SDXL，夏日花園，Canny。 | [原圖](screens/v2-control.jpg) | [原圖](screens/v3-control.jpg) | [原圖](screens/control-1440-essential-dark.jpg) | 區分原圖、CPU 邊緣預覽及引擎結果。缺少控制元件時仍應能檢查設定。 |
| **畫風參考**　SDXL，夏日花園，畫風模式。 | [原圖](screens/v2-style.jpg) | [原圖](screens/v3-style.jpg) | [原圖](screens/style-1440-essential-dark.jpg) | 正式權重為 0–2，另有作用區間，不能把預覽百分比直接當成原生單位。 |
| **角色外觀參考**　SDXL，夏日花園，外觀模式。 | [原圖](screens/v2-character.jpg) | [原圖](screens/v3-character.jpg) | [原圖](screens/character-1440-essential-dark.jpg) | 模式與輸入分開選擇。保留身分一致性限制，沒有把單張參考當成身分鎖定。 |
| **FLUX 純文字**　FLUX.1 Schnell，文字流程。 | [原圖](screens/v2-flux.jpg) | [原圖](screens/v3-flux.jpg) | [原圖](screens/flux-1440-essential-dark.jpg) | 顯示元件和步數限制。預覽可用示意值，正式提交須核對模型元件。 |
| **FLUX PVC LoRA**　Schnell PVC 附加流程。 | [原圖](screens/v2-pvc.jpg) | [原圖](screens/v3-pvc.jpg) | [原圖](screens/pvc-1440-essential-dark.jpg) | 預覽將附加選項收在元件設定。正式版有獨立表單，不混用 Checkpoint LoRA。 |
| **FLUX VAE 圖生圖**　Schnell，夏日花園，固定 512 × 512。 | [原圖](screens/v2-vae.jpg) | [原圖](screens/v3-vae.jpg) | [原圖](screens/vae-1440-essential-dark.jpg) | 保留輸入縮放和強度範圍，不開放與 PVC 或自訂尺寸混用。 |
| **Krea 2**　Krea 2 Turbo 文字流程。 | [原圖](screens/v2-krea2.jpg) | [原圖](screens/v3-krea2.jpg) | [原圖](screens/krea2-1440-essential-dark.jpg) | 列出支援尺寸與固定取樣，元件檢查獨立。生成和查詢狀態由該流程負責。 |
| **簡易創作 · 起始配方**　已載入 Animagine 起始配方。 | [原圖](screens/v2-recipe.jpg) | [原圖](screens/v3-recipe.jpg) | [原圖](screens/recipe-1440-essential-dark.jpg) | 保留配方範例及步驟，配方可用性取決於模型登記。歷史圖片獨立於目前表單。 |
| **簡易創作 · 像素 LoRA**　已載入像素 LoRA 配方。 | [原圖](screens/v2-pixel.jpg) | [原圖](screens/v3-pixel.jpg) | [原圖](screens/pixel-1440-essential-dark.jpg) | 核對基底與 LoRA 登記。同家族換配方後保留既有成圖，不把舊圖認成新配方結果。 |
| **簡易創作 · 單圖畫風**　已載入單圖畫風，選擇夏日花園。 | [原圖](screens/v2-single.jpg) | [原圖](screens/v3-single.jpg) | [原圖](screens/single-1440-essential-dark.jpg) | 可經圖文選擇器更換素材，保留範例、上傳與配方程度。 |
| **作品庫**　使用中作品，沒有選取。 | [原圖](screens/v2-gallery.jpg) | [原圖](screens/v3-gallery.jpg) | [原圖](screens/gallery-1440-essential-dark.jpg) | 正式版只有測試庫的已保存作品。預覽的展示數量、收藏與評分不會寫入。 |
| **實驗比較**　未選擇快速比較作品。 | [原圖](screens/v2-experiments.jpg) | [原圖](screens/v3-experiments.jpg) | [原圖](screens/experiments-1440-essential-dark.jpg) | 正式版等待使用者選取，預覽提供示範配對。選取後核對參數與已知差異。 |
| **參考素材**　使用中素材，九張示例圖。 | [原圖](screens/v2-assets.jpg) | [原圖](screens/v3-assets.jpg) | [原圖](screens/assets-1440-essential-dark.jpg) | 保留用途、封存、管理與版本保護。正式預設固定排版，不會改動作品排版。 |
| **模型庫**　Checkpoint 卡片，技術詳情收合。 | [原圖](screens/v2-models.jpg) | [原圖](screens/v3-models.jpg) | [原圖](screens/models-1440-essential-dark.jpg) | 正式樣本只登記兩筆展示模型，尺寸和來源可展開。常用、編輯和適用的套用入口保留。 |
| **訓練工作區**　未選資料集。 | [原圖](screens/v2-training.jpg) | [原圖](screens/v3-training.jpg) | [原圖](screens/training-1440-essential-dark.jpg) | 正式版先等待匯入，預覽含示意進度。有資料時另驗已保存修訂和待補篩選。 |
| **系統資訊**　總覽，未執行分類掃描。 | [原圖](screens/v2-system.jpg) | [原圖](screens/v3-system.jpg) | [原圖](screens/system-1440-essential-dark.jpg) | 引擎和主機資料來源分開，未檢查與未知值不套用預覽的正常數字。 |
| **設定**　連線設定，未編輯。 | [原圖](screens/v2-settings.jpg) | [原圖](screens/v3-settings.jpg) | [原圖](screens/settings-1440-essential-dark.jpg) | 真實連線測試與儲存分離，顯示偏好只作用於目前瀏覽器。 |

## UX20-02 · 從重繪到還原

[重繪旅程](garden.json)使用有九筆已完成任務的隔離庫，右側成圖為 1672 × 941，左側輸入為 1024 × 1024。只替換這九筆歷史圖的顯示內容。新提交、入庫、比較與還原使用測試服務的 API。

1. 從「夏日花園」開啟素材選擇器，選其他圖片後取消。焦點返回原卡片，捲動高度與來源 ID 不變。再確認換圖並換回花園。
2. 將強度從 60% 調到 65%。預覽拉伸後取消，仍為等比例補白。切至第二張輸出，放大再符合畫布，保留來源和提示詞。這段操作未展開進階設定。
3. 簡潔模式用 Ctrl + Enter，完整模式用按鈕，各明確提交一次。分別匯入，依兩個作品 ID 核對比較欄位。另改提示詞後從清單載入，確認捨棄前仍是未保存內容，接受後才回填原提示詞、素材及 Seed。

## UX20-03 · 請求與編輯保護

| 操作 | 核對結果 |
| --- | --- |
| [圖片重繪](garden.json) | 兩次 UUID 相異，移除 request_id 後整份請求相同。來源、縮放、denoise 0.65、模型、提示詞、1024 × 1024 及 Seed 均保留。 |
| [有序 LoRA](journey.json) | 另以 64 × 64 重繪表單交叉驗證保存與未存草稿。第二筆移到首位，模型／CLIP 權重為 0.45／0.65，另一筆為 1／1。兩次提交均為 26 步、CFG 5.5、dpmpp_2m、karras。另比對還原前後表單。 |
| [局部修補](inpaint-requests.json) | 兩種風格均明確提交一般修補 v2。原圖及遮罩 ID、順序、外擴、羽化、取樣與輸出一致。切換不另外派送。三組請求都保留字串 Seed `18446744073709551615`。 |
| [快捷鍵](../../../frontend/tests/compact-studio.spec.ts)與[恢復](../../../frontend/tests/inpaint-recovery.spec.ts) | 組字、彈窗、隱藏編輯器及待確認狀態不觸發新生成。回應延遲時第二次快捷鍵不重送。待確認以原識別碼及原參數核對。畫面矩陣監聽生成及訓練寫入，切換本身沒有送出請求。 |

## UX20-04 · 視窗、抽屜及例外

以下是獨立操作案例，並未把每個視窗與錯誤再乘以 12。個別案例名稱見[測試清單](cases.json)。

| 範圍 | 實際操作與結果 |
| --- | --- |
| [流程、模型、預設](../../../frontend/tests/compact-studio.spec.ts)與[封面](../../../frontend/tests/desktop-acceptance-matrix.spec.ts) | 流程選單保留架構限制。模型搜尋可取消，差異表可選擇只換模型或明確套用。重繪不套文生圖預設。同名、失效或不相容項目有阻擋。封面依模型來源保存。 |
| [草稿與設定交換](../../../frontend/tests/settings-transfer.spec.ts) | 核對檔案、貼上、下載與匯入預覽。取消、錯誤架構、讀檔失敗及過期驗證均不覆寫表單。 |
| [選圖、縮放與重繪](../../../frontend/tests/ux17.spec.ts) | 選圖支援搜尋與跨頁。取消返回原按鈕，套用後才更新縮放。62.5% 提交為 0.625。 |
| [遮罩](../../../frontend/tests/mask-editor.spec.ts)及[修補版本](../../../frontend/tests/fooocus-recovery.spec.ts) | 未存筆畫切換風格後仍在，保存前阻擋生成。另驗 v1、羽化 v2 及 Fooocus v3 的原請求恢復與限制。 |
| [結構](../../../frontend/tests/structure-recovery.spec.ts)及[參考](../../../frontend/tests/reference-recovery.spec.ts) | Canny 預覽需明確觸發。Pose、Depth 分別驗證來源與恢復。畫風和角色模式保留各自的原生權重與警示。 |
| [提示詞助手](../../../frontend/tests/prompt-converter.spec.ts)、LoRA、取樣 | 轉換逾時或錯誤時保留原文，預覽後才套用。LoRA 可重排、停用及分別調整權重。取樣抽屜取消後不修改原表單。 |
| [成圖資訊](../../../frontend/tests/result-stage.spec.ts)與[任務抽屜](../../../frontend/tests/task-drawer-pagination.spec.ts) | 空畫布、空清單、讀取失敗、無縮圖、缺原圖、遲到回應和收藏失敗分別檢查。驗證鍵盤範圍、全螢幕返回、分頁、原任務、取消及停止確認。 |
| [燈箱及跨頁選取](../../../frontend/tests/gallery-selection.spec.ts)、[比較選圖](../../../frontend/tests/extended-experiments.spec.ts)、[素材](../../../frontend/tests/asset-handoff.spec.ts) | 取消比較保留既有選取，未知值不標差異。未存筆記與評分阻擋換圖。兩種風格各驗六個轉用入口，缺檔和封存不可轉用。 |
| [工作區](../../../frontend/tests/ux19.spec.ts)、[訓練](../../../frontend/tests/training-control.spec.ts)、[系統與設定](../../../frontend/tests/ui-style.spec.ts) | 補驗三種排版、五類模型兩種布局、有資料的訓練四步、系統分頁與五類設定。訓練準備與啟動分離。過期及未檢查資料不做正常判定，診斷下載與預覽一致。 |

本次發現同一模型家族切換配方時，簡易創作會清空成圖，但仍選著原任務。已改為跨家族才重設，保留同家族成圖及其來源，並在三組簡易創作切換前後核對畫布。測試也改以任務與輸出序號定位多張成圖，以名稱找回被較新作品推往下一頁的測試作品。

## 驗證環境與限制

- 前端建置、型別、lint、格式、npm test 及文件連結檢查通過。Playwright 分批執行，按檔名與案例名稱去重後 30 個檔案共 235 項通過。最終以同一個隔離服務連續執行 ux20.spec.ts 的 16 項案例，全部通過。診斷案例刻意留下兩筆待確認任務，混跑時分頁會讀到 27 筆。以獨立測試服務驗證原有 25 筆斷言與最早一頁。
- 重現畫面時，先在 frontend 建置，再分別執行 `npx playwright test workspace-ux14.spec.ts` 與 `npx playwright test ux20.spec.ts`，為兩次執行指定不同的 `--output` 目錄。使用已安裝 Chrome 時設定 `ATELIER_BROWSER_CHANNEL=chrome`。畫面及逐組 JSON 由 Playwright 輸出。版本庫保留 60 張原尺寸對照圖及 240 筆含 SHA256 的量測，完整 280 張原圖另存於本機 `runtime/quality/ux20/screens`。
- 正式前端、瀏覽器鍵盤、畫面量測和隔離 FastAPI 讀寫為實測。歷史圖、模型目錄、引擎回應及訓練程序為受控資料。未操作正式資料庫、真實 GPU 或訓練，未執行全專案測試。自動檢查不能保證任意背景的文字對比。390px 是既有窄視窗回歸，真人及觸控驗收仍獨立追蹤。
