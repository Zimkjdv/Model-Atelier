import { test, expect, type Page, type Locator } from '@playwright/test'
import {
  chooseCheckpoint,
  chooseSourceImage,
  switchArchitecture,
  expandDetails,
} from './checkpoint-studio'

test.use({ viewport: { width: 1440, height: 900 } })
const menu = (page: Page) => page.getByRole('combobox', { name: '創作工作流程' })
const generate = (page: Page) => page.getByRole('button', { name: '生成圖片', exact: true })
async function toggle(page: Page) {
  for (const name of ['完整模式', '簡潔模式'])
    await page.locator('.app-topbar').getByRole('button', { name }).click()
}
async function checkRange(input: Locator, valid: string[], invalid: string[]) {
  for (const n of invalid) {
    await input.fill(n)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
  }
  for (const n of valid) {
    await input.fill(n)
    await expect(input).not.toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveValue(n)
  }
}

test('UX17 repaint has transactional sizing and submits exact strength after changing styles and results', async ({
  page,
  request,
}, info) => {
  const initial = await (await request.get('/qa/state')).json()
  await request.post('/qa/engine/success')
  await request.post('/api/engine/capabilities/sync')
  await request.post('/qa/studio-results?registered=true')
  try {
    await page.goto('/#/studio/checkpoint')
    await chooseCheckpoint(page, 'demo.safetensors')
    await menu(page).selectOption('image')
    await chooseSourceImage(page, '#image-asset', initial.asset_id)
    const prompt = page.locator('#draft-prompt')
    await prompt.fill('coastal hills')
    const percent = page.locator('#repaint-percent')
    const range = page.getByRole('slider', { name: '重繪強度滑桿' })
    const trigger = page.getByRole('button', { name: /圖片重繪設定/ })
    await range.fill('60')
    await expect(percent).toHaveValue('60')
    await expect(page.locator('#image-denoise')).toHaveValue('0.6')
    const fields = [
      page.locator('#draft-model'),
      page.locator('#image-asset'),
      percent,
      range,
      trigger,
      prompt,
    ]
    let top = 0
    for (const field of fields) {
      await expect(field).toBeInViewport({ ratio: 1 })
      const box = await field.boundingBox()
      expect(box!.y).toBeGreaterThan(top)
      top = box!.y
    }
    await expect(page.getByRole('group', { name: '近期生成' }).getByRole('button')).toHaveCount(9)
    await page.screenshot({ path: info.outputPath('repaint.png') })
    await page.getByRole('button', { name: '4:3', exact: true }).click()
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: '圖片重繪設定' })
    await expect(dialog).toContainText('原圖 64 × 64 → 輸出 1152 × 864')
    await expect(dialog).toContainText('透明區域合成為白底')
    const resize = dialog.getByLabel('輸入圖片縮放')
    await expect(dialog.locator('img')).toHaveCSS('object-fit', 'contain')
    await expect(dialog.locator('.input-preview')).toHaveCSS(
      'background-color',
      'rgb(255, 255, 255)',
    )
    await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 64)
    await dialog.screenshot({ path: info.outputPath('resize.png') })
    await resize.selectOption('stretch')
    await expect(dialog.locator('img')).toHaveCSS('object-fit', 'fill')
    await dialog.getByRole('button', { name: '取消' }).click()
    await expect(trigger).toBeFocused()
    await expect(page.locator('#image-resize')).toHaveValue('fit')
    await trigger.click()
    await resize.selectOption('stretch')
    await dialog.getByRole('button', { name: '套用設定' }).click()
    await page.getByRole('button', { name: '還原重繪強度' }).click()
    await expect(percent).toHaveValue('100')
    await expect(page.locator('#image-resize')).toHaveValue('stretch')
    await percent.fill('62.5')
    await toggle(page)
    await expect(percent).toHaveValue('62.5')
    await page.getByRole('group', { name: '近期生成' }).getByRole('button').nth(7).click()
    await expect(page.locator('.result-viewport img')).toHaveJSProperty('naturalWidth', 648)
    await expect(page.locator('#image-asset')).toHaveJSProperty('value', initial.asset_id)
    await expect(prompt).toHaveValue('coastal hills')
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(initial.prompts)
    const sent = page.waitForResponse('**/api/generate')
    await generate(page).click()
    const result = await sent
    expect(result.ok(), await result.text()).toBeTruthy()
    expect(result.request().postDataJSON()).toMatchObject({
      denoise: 0.625,
      reference_resize: 'stretch',
      image_asset_id: initial.asset_id,
    })
  } finally {
    await request.post('/qa/studio-results/reset')
    await request.post('/qa/engine/uncertain')
  }
})

test('UX17 engine boundaries apply without clamping existing denoise', async ({ page }) => {
  await page.route('**/api/engine/capabilities', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    await route.fulfill({
      json: {
        ...data,
        engine_matches: true,
        available: true,
        stale: false,
        bounds: { ...data.bounds, denoise: { min: 0.2, max: 0.8 } },
      },
    })
  })
  await page.goto('/#/studio/checkpoint')
  await menu(page).selectOption('image')
  const field = page.locator('#repaint-percent')
  await expect(field).toHaveAttribute('max', '80')
  await expect(field).toHaveValue('100')
  await checkRange(field, ['20', '80', '62.5'], ['19.99', '80.1'])
  await page.getByRole('button', { name: '還原重繪強度' }).click()
  await expect(field).toHaveValue('80')
})

test('UX17 mask editor, saved selection and blend controls preserve independent pixel limits', async ({
  page,
  request,
}, info) => {
  const state = await (await request.get('/qa/state')).json()
  await page.goto('/#/studio/inpaint')
  await chooseSourceImage(page, '#inpaint-source', state.asset_id)
  await page.locator('#inpaint-mask').selectOption(state.mask_asset_id)
  await expect(page.locator('.mask-status')).toContainText('已選遮罩')
  await expect(page.locator('.mask-actions img')).toBeVisible()
  await page.getByRole('slider', { name: '羽化（px）' }).fill('14')
  await expect(page.locator('#inpaint-feather')).toHaveValue('14')
  await page.locator('.source-settings summary', { hasText: '局部修補設定' }).click()
  await expect(page.locator('#inpaint-model')).toBeVisible()
  await expect(page.locator('#inpaint-denoise')).toBeVisible()
  for (const id of ['grow', 'feather'])
    await checkRange(page.locator('#inpaint-' + id), ['0', '64'], ['-1', '2.5', '65'])
  await page.getByRole('button', { name: '生成結果', exact: true }).click()
  await page.getByRole('button', { name: '編輯遮罩', exact: true }).click()
  await expect(page.locator('#mask-brush')).toBeFocused()
  await page.screenshot({ path: info.outputPath('mask.png') })
  await page.getByRole('button', { name: '查看合成' }).click()
  await expect(page.locator('.stage-supplement summary')).toBeFocused()
  await expect(page.getByRole('button', { name: '預覽合成遮罩' })).toBeVisible()
  await toggle(page)
  await expect(page.locator('#inpaint-mask')).toHaveValue(state.mask_asset_id)
  await expect(page.locator('#inpaint-grow')).toHaveValue('64')
  await expect(page.locator('#inpaint-feather')).toHaveValue('64')
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts)
})

test('UX17 structure and reference preserve native units and guard thresholds', async ({
  page,
  request,
}, info) => {
  const state = await (await request.get('/qa/state')).json()
  await page.goto('/#/studio/checkpoint')
  await page.locator('.app-topbar').getByRole('button', { name: '完整模式' }).click()
  await page.goto('/#/studio/control')
  await expect(page.locator('.studio-advanced #control-strength')).toHaveCount(1)
  await page.locator('.app-topbar').getByRole('button', { name: '簡潔模式' }).click()
  await expect(page.locator('.source-fields #control-strength')).toBeVisible()
  await chooseSourceImage(page, '#control-source', state.asset_id)
  await page.getByRole('slider', { name: '控制強度滑桿' }).fill('1.25')
  await expect(page.locator('#control-strength')).toHaveValue('1.25')
  await checkRange(page.locator('#control-strength'), ['10', '1.75'], ['0', '10.1'])
  await toggle(page)
  await expect(page.locator('#control-strength')).toHaveValue('1.75')
  await page.screenshot({ path: info.outputPath('control.png') })
  await page.getByRole('button', { name: '生成結果', exact: true }).click()
  await page.getByRole('button', { name: '查看 Canny 預覽' }).click()
  await expect(page.getByRole('button', { name: '預覽 Canny 邊緣' })).toBeFocused()
  await expect(page.locator('.source-settings summary')).toContainText('結構引導設定')
  await page.locator('.preflight-fields button', { hasText: '結構控制模型' }).click()
  await expect(page.locator('#control-model')).toBeFocused()
  await expect(page.locator('.studio-advanced')).not.toHaveAttribute('open', '')
  await checkRange(page.locator('#control-end'), ['1'], ['0'])
  await checkRange(page.locator('#control-high'), ['0.99'], ['0.3', '1'])
  for (const kind of ['pose', 'depth']) {
    await page.locator('#control-kind').selectOption(kind)
    await expect(page.locator('#control-low')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '查看來源圖' })).toBeVisible()
  }
  await menu(page).selectOption('reference')
  await chooseSourceImage(page, '#reference-source', state.asset_id)
  for (const mode of ['style', 'character']) {
    await page.locator('#reference-mode').selectOption(mode)
    await page.getByRole('slider', { name: '參考權重滑桿' }).fill('1.51')
    await expect(page.locator('#reference-weight')).toHaveValue('1.51')
    await checkRange(page.locator('#reference-weight'), ['0', '2', '0.6'], ['-0.1', '2.01'])
    await toggle(page)
    await expect(page.locator('#reference-source')).toHaveJSProperty('value', state.asset_id)
    await expect(page.locator('#reference-mode')).toHaveValue(mode)
    await expect(page.locator('#reference-weight')).toHaveValue('0.6')
  }
  await expect(page.getByText(/無法保證身分一致/).first()).toBeVisible()
  await page.screenshot({ path: info.outputPath('reference.png') })
  await page.locator('.source-settings summary', { hasText: '風格參考設定' }).click()
  await expect(page.locator('#reference-ipadapter')).toBeVisible()
  await expect(page.locator('#reference-clip_vision')).toBeVisible()
  await checkRange(page.locator('#reference-end'), ['0.9'], ['0'])
  await expect(generate(page)).toBeDisabled()
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts)
})

test('UX17 FLUX text generation keeps the Schnell step limits', async ({ page }) => {
  await page.goto('/#/studio/flux')
  await expandDetails(page.locator('.studio-advanced:visible'))
  await checkRange(page.locator('#flux-steps'), ['1', '4'], ['0', '1.5', '5'])
  await expect(page.locator('#flux-extension-image')).toHaveCount(0)
})

test('UX17 FLUX VAE source, denoise and resize retain the fixed composition', async ({
  page,
  request,
}, info) => {
  const { asset_id } = await (await request.post('/qa/flux-extensions')).json()
  try {
    await page.goto('/#/studio/flux')
    await menu(page).selectOption('image')
    await chooseSourceImage(page, '#flux-extension-image', asset_id)
    await page.locator('#flux-extension-prompt').fill('mountains')
    await checkRange(page.locator('#flux-extension-denoise'), ['0.05', '0.6'], ['0.049', '1'])
    await page.locator('#flux-extension-resize').selectOption('stretch')
    await toggle(page)
    await expect(page.locator('#flux-extension-resize')).toHaveValue('stretch')
    await expect(page.locator('#flux-extension-denoise')).toHaveValue('0.6')
    await expect(page.locator('.fixed-output-size:visible')).toContainText('512 × 512')
    await expect(generate(page)).toBeEnabled()
    await page.screenshot({ path: info.outputPath('flux.png') })
  } finally {
    await request.post('/qa/flux-extensions?enabled=false')
  }
})

test('UX17 Krea workflow sizes, component gate, draft and random seed stay separate from FLUX', async ({
  page,
  request,
}, info) => {
  await request.post('/qa/krea2?enabled=false')
  await page.goto('/#/studio/krea2')
  const form = page.locator('.krea-settings')
  await page.locator('#krea-prompt').fill('snow on a ridge')
  const generateOne = form.getByRole('button', { name: '生成一張' })
  await expect(form.getByRole('button', { name: '重新檢查' })).toBeEnabled()
  await expect(generateOne).toBeDisabled()
  const workflow = await (await request.get('/api/krea2/workflow')).json()
  const options = form.locator('.krea-sizes button')
  await expect(options).toHaveCount(workflow.sizes.length)
  for (const [w, h] of workflow.sizes) {
    const option = options.filter({ hasText: w + ' × ' + h })
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(form.locator('.krea-readiness')).toContainText(workflow.sampling.sampler_name)
  await expandDetails(form.locator('.krea-drafts'))
  await form.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('草稿已保存。', { exact: true })).toBeVisible()
  await form.locator('.krea-drafts summary').click()
  await page.route(
    '**/api/krea2/readiness',
    (route) => route.fulfill({ status: 503, json: { detail: '引擎暫時無法連線' } }),
    { times: 1 },
  )
  await form.getByRole('button', { name: '重新檢查' }).click()
  await expect(form.locator('.krea-readiness')).toContainText('引擎暫時無法連線')
  await expect(generateOne).toBeDisabled()
  await request.post('/qa/krea2')
  try {
    await form.getByRole('button', { name: '重新檢查' }).click()
    await expect(generateOne).toBeEnabled()
    await expect(form.locator('.krea-readiness')).toContainText('模型元件已就緒')
    await expect(page.locator('#krea-prompt')).toHaveValue('snow on a ridge')
    await switchArchitecture(page, 'FLUX.1 [schnell]')
    await expect(page.locator('#flux-steps')).toHaveValue('4')
    await switchArchitecture(page, 'Krea 2 Turbo')
    await expect(options.last()).toHaveAttribute('aria-pressed', 'true')
    await expect(generateOne).toBeEnabled()
    await page.screenshot({ path: info.outputPath('krea.png') })
    const sent = page.waitForRequest('**/api/krea2/generate')
    await generateOne.click()
    const body = (await sent).postDataJSON()
    expect(body.seed).toMatch(/^\d{1,20}$/)
    expect([body.width, body.height]).toEqual(workflow.sizes.at(-1))
  } finally {
    await request.post('/qa/krea2?enabled=false')
  }
})
