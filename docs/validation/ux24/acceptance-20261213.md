# UX21–UX24 簡潔模式首屏與操作驗收 · 2026-12-13

[Roadmap](../../planning/roadmap.md#ux21) · [八組畫面對照](compare.html) · [120 筆量測](matrix.json) · [通過的案例](cases.json)

<a id="canvas"></a>

## UX21 · 簡易創作

用同一張「海風與暮色」成圖比對 [UX20](../ux20/acceptance-20261213.md) 與本次修改。1440 × 900 下，單圖畫風由 457 × 257 增至 846 × 476，V2 與 V3 預覽為 848 × 477。下表是載入配方後符合畫布的實際顯示尺寸，以 CSS 像素四捨五入。輸出檔仍為 1672 × 941。

| 視窗 | 起始配方 | 像素 LoRA | 單圖畫風 |
| --- | --- | --- | --- |
| 1280 × 800 | 716 × 403 | 716 × 403 | 716 × 403 |
| 1440 × 900 | 846 × 476 | 846 × 476 | 846 × 476 |
| 1920 × 1080 | 1288 × 725 | 1288 × 725 | 1288 × 725 |

[桌面驗證](../../../frontend/tests/ux20.spec.ts)在簡潔模式下要求這三組成圖寬度達視窗的 55% 以上。回到設定欄頂端後，提示詞輸入區上下緣中央必須能直接命中。單圖畫風另測素材卡與參考程度滑桿。展開與收合配方和九張近期結果均保留原描述，收合時仍可切換成圖。此門檻僅適用於上述橫向測試圖。

[簡易配方](../../../frontend/tests/simple-recipes.spec.ts)涵蓋上傳、示範圖、放大後按 Escape 返回、調整程度、保存及轉入進階。[既有成圖與離線錯誤](../../../frontend/tests/simple-content.spec.ts)另涵蓋 390 和 2732 像素寬度。載入前保留畫布原有高度上限，載入後才使用收合釋出的空間。

<a id="actions"></a>

## UX22–UX23 · 操作核對

| 情境 | 核對結果 |
| --- | --- |
| [結構引導及風格參考](../../../frontend/tests/ux17.spec.ts) | 控制強度滑桿為 0.01–10，精確數值仍接受大於 0 且不超過 10 的值。畫風和角色沿用 0–2。切換模式保留數值。點缺少控制模型的欄位提示可直接展開設定並聚焦。 |
| [局部修補](../../../frontend/tests/inpaint-recovery.spec.ts) | 已存遮罩顯示縮圖，未保存筆畫保留警示。羽化與擴張分開驗證 0–64 整數像素。修補版本、縮放、改動幅度及外擴可在專屬設定操作。[Fooocus](../../../frontend/tests/fooocus-recovery.spec.ts) 維持固定改動幅度。 |
| [圖片重繪](../../../frontend/tests/result-stage.spec.ts) | 只保存所選輸出。管理整批開啟對應任務，未確認前兩張均未匯入。讀圖失敗仍保留重試與作品庫入口。 |
| [模型庫與素材庫](../../../frontend/tests/ux19.spec.ts) | 鍵盤操作可到 FLUX、Krea 2 工作台。素材卡片編輯、取消、保存後返回鉛筆按鈕。[長名稱](../../../frontend/tests/primary-gaps.spec.ts)保留省略、工具提示、列高及鍵盤操作。 |

## UX24 · 測試範圍

Windows Chrome 執行正式 Vue 建置，沿用 [UX14 工作區](../../../frontend/tests/workspace-ux14.spec.ts)與 [UX20 創作情境](../../../frontend/tests/ux20.spec.ts)的隔離資料。比較頁可切換 UX20、V3 或 V2 作為左側對照，右側為本次實作。保留八組 1440 × 900 深色畫面。量測另含一般起始配方與角色外觀，共十組，每組三種桌面尺寸、兩種介面風格、深淺主題。全部 120 筆頁面水平溢出為零，主區塊中心均可命中，[axe 自動檢查](../../../frontend/tests/desktop-capture.ts)未回報違規。96 筆創作畫面另查生成鈕位置與遮擋。

前端 build、lint、format:check、npm test 及文件連結檢查通過。Playwright 分批執行並按檔名及案例名稱去重，18 個檔案共 117 項通過。重繪、修補以隔離 API 核對兩種風格的明確提交。使用 Chrome 重現畫面時，在 frontend 執行 npm run build，設定 ATELIER_BROWSER_CHANNEL=chrome，再用 npx playwright test 分別執行 workspace-ux14.spec.ts 與 ux20.spec.ts，指定不同的 --output 目錄。

引擎、模型目錄及歷史圖片使用測試資料。未使用正式資料庫、實機 GPU 或訓練，也未執行全專案測試或真人驗收。
