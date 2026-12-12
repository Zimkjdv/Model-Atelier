import { chooseCheckpoint, switchArchitecture } from './checkpoint-studio'
import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'

const maxSeed = '18446744073709551615'
const demo = 'demo.safetensors'
const manifest = JSON.parse(await readFile('../models/animagine-xl-4.0-opt.json', 'utf8'))
const generate = (page: Page) => page.getByRole('button', { name: '生成圖片', exact: true })
const menu = (page: Page) => page.getByRole('combobox', { name: '創作工作流程' })
const quickSeed = (page: Page) => page.locator('.quick-seed:visible input')
const topbar = (page: Page) => page.locator('.app-topbar')

test.beforeEach(async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await request.post('/qa/extended-models')
  await request.post('/qa/simple-creation')
  await request.post('/qa/engine/success')
  const { engine_url } = await (await request.get('/api/models')).json()
  expect(
    (
      await request.put('/api/models/metadata', {
        data: { engine_url, name: demo, architecture: 'sdxl', sha256: manifest.sha256 },
      })
    ).ok(),
  ).toBe(true)
  await request.post('/api/engine/capabilities/sync')
})
test.afterEach(async ({ request }) => {
  await request.post('/qa/extended-models/reset')
  await request.post('/qa/simple-creation?enabled=false')
  await request.post('/qa/engine/uncertain')
  await request.post('/api/engine/capabilities/sync')
})

test('the workflow menu keeps independent image workflows and explains architecture changes', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/qa/state')).json()
  await page.goto('/#/studio/checkpoint')
  const select = menu(page)
  await expect(select.locator('option')).toHaveText([
    '文字創作',
    '圖片重繪',
    '局部修補',
    '結構引導',
    '風格參考',
  ])
  await select.selectOption('image')
  const asset = await (await request.get('/api/assets/' + state.asset_id)).json()
  await page.locator('#image-asset').click()
  const picker = page.getByRole('dialog', { name: '選擇參考圖片' })
  await picker.getByLabel('搜尋素材').fill(asset.title)
  await picker.locator('.asset-options button').filter({ hasText: asset.title }).first().click()
  await picker.getByRole('button', { name: '確認選取' }).click()
  await switchArchitecture(page, 'FLUX.1 [schnell]')
  await expect(select).toHaveValue('text')
  await expect(page.locator('.workflow-hint')).toContainText('FLUX 僅支援')
  await expect(select.locator('option', { hasText: '轉至 Checkpoint' })).toHaveCount(3)
  await page.locator('.sampling-trigger:visible').click()
  const drawer = page.getByRole('dialog')
  await drawer.getByLabel('步數').fill('5')
  await expect(drawer.getByRole('button', { name: '套用取樣設定' })).toBeDisabled()
  await drawer.getByLabel('步數').fill('3')
  await drawer.getByRole('button', { name: '套用取樣設定' }).click()
  await expect(page.locator('#flux-steps')).toHaveValue('3')
  await select.selectOption('image')
  await expect(page.locator('#flux-extension-kind')).toHaveValue('image')
  await expect(page.locator('.fixed-output-size:visible')).toContainText('512 × 512')
  await page.locator('#flux-extension-kind').selectOption('lora')
  await expect(select).toHaveValue('text')
  await switchArchitecture(page, 'Checkpoint／SDXL')
  await expect(select).toHaveValue('image')
  await expect(page.locator('#image-asset')).toHaveJSProperty('value', state.asset_id)
  await switchArchitecture(page, 'Krea 2 Turbo')
  await expect(page.locator('.workflow-hint')).toContainText('Krea 2 僅支援文字')
  await expect(select.locator('option', { hasText: '轉至 Checkpoint' })).toHaveCount(4)
  await expect(page.locator('.krea-submit kbd')).toBeVisible()
  page.once('dialog', (d) => d.dismiss())
  await select.selectOption('image')
  await expect(select).toHaveValue('text')
  await expect(page).toHaveURL(/studio\/krea2$/)
  page.once('dialog', (d) => d.accept())
  await select.selectOption('image')
  await expect(page.locator('#image-asset')).toBeVisible()
  for (const mode of ['inpaint', 'control', 'reference']) {
    await select.selectOption(mode)
    await expect(page.locator('#' + mode + '-prompt')).toBeVisible()
    await quickSeed(page).fill(maxSeed)
    await expect(page.locator('#' + mode + '-seed')).toHaveValue(maxSeed)
    await expect(generate(page)).toBeDisabled()
  }
  await select.selectOption('text')
  await expect(page.locator('#checkpoint-workflow')).toHaveValue('text2image')
  await topbar(page).getByRole('button', { name: '完整模式' }).click()
  await expect(page.locator('.workflow-switch button')).toHaveCount(5)
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts)
})

test('graphic model selection stages only preset fields and keeps size and prompt validation', async ({
  page,
}, info) => {
  await page.goto('/#/studio/checkpoint')
  await chooseCheckpoint(page, 'alternate.safetensors')
  await expect(page.locator('.model-thumb svg')).toBeVisible()
  await page.locator('#draft-prompt').fill('morning garden')
  await quickSeed(page).fill(maxSeed)
  const open = page.getByRole('button', { name: '圖文選模與預設' })
  const picker = page.getByRole('dialog', { name: '圖文選模' })
  await open.click()
  await picker.getByLabel('搜尋模型').fill('demo')
  await expect(picker.locator('.picker-options button')).toHaveCount(1)
  await picker.getByRole('button', { name: /demo.safetensors/ }).click()
  await expect(picker.getByRole('img')).toBeVisible()
  await expect(picker.locator('tr.changed')).not.toHaveCount(0)
  await expect(picker.getByRole('row', { name: /Steps/ })).toContainText('28')
  await picker.screenshot({ path: info.outputPath('model.png') })
  await picker.getByRole('button', { name: '取消' }).click()
  await expect(page.locator('#draft-model')).toHaveJSProperty('value', 'alternate.safetensors')
  await open.click()
  await picker.getByRole('button', { name: /demo.safetensors/ }).click()
  await picker.getByRole('button', { name: '套用模型與預設' }).click()
  await expect(page.locator('#draft-model')).toHaveJSProperty('value', demo)
  await expect(page.locator('.model-thumb img')).toBeVisible()
  await expect(page.locator('#steps')).toHaveValue('28')
  await expect(page.locator('#draft-prompt')).toHaveValue('morning garden')
  await expect(quickSeed(page)).toHaveValue(maxSeed)
  await expect(generate(page)).toBeEnabled()
  await page.screenshot({ path: info.outputPath('checkpoint.png') })
  await expect(quickSeed(page)).toBeInViewport({ ratio: 1 })
  expect(
    (
      await new AxeBuilder({ page })
        .include('.studio-settings')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([])
  const summary = page.locator('.studio-option summary', { hasText: '負面提示詞' })
  await summary.click()
  await page.locator('#draft-negative').fill('fog')
  await summary.click()
  await expect(summary).toContainText('已設定')
  for (const [ratio, w, h] of [
    ['1:1', '1024', '1024'],
    ['3:4', '864', '1152'],
    ['4:3', '1152', '864'],
    ['16:9', '1536', '864'],
  ] as const) {
    const button = page.getByRole('button', { name: ratio, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#width')).toHaveValue(w)
    await expect(page.locator('#height')).toHaveValue(h)
  }
  await page.getByRole('button', { name: '自訂尺寸', exact: true }).click()
  await expect(page.locator('#width')).toBeFocused()
  for (const value of ['56', '8193', '1025']) {
    await page.locator('#width').fill(value)
    await expect(generate(page)).toBeDisabled()
  }
  await page.locator('#width').fill('1024')
  await expect(generate(page)).toBeInViewport({ ratio: 1 })
  await expect(generate(page)).toBeEnabled()
})

test('LoRA summary follows ordering, separate strengths, activation and removal', async ({
  page,
}) => {
  const { engine_url } = await (await page.request.get('/api/models')).json()
  await page.route('**/api/loras', (route) =>
    route.fulfill({
      json: {
        engine_url,
        synced_at: '2026-12-12T00:00:00Z',
        sync_error: null,
        loras: ['one', 'two', 'three', 'four', 'five'].map((name) => ({
          name,
          architecture: 'sdxl',
          version: 'test',
          listed: true,
        })),
      },
    }),
  )
  await page.goto('/#/studio/checkpoint')
  await chooseCheckpoint(page, demo)
  await page.getByRole('button', { name: '新增 LoRA', exact: true }).click()
  const summary = page.locator('details.advanced-controls > summary')
  await expect(page.getByRole('dialog', { name: 'LoRA 設定' })).toBeVisible()
  for (const name of ['one', 'two']) {
    await page.locator('#creation-lora').selectOption(name)
    await page.getByRole('button', { name: '加入 LoRA' }).click()
  }
  await expect(summary).toContainText('啟用 2 / 2')
  expect(
    (
      await new AxeBuilder({ page })
        .include('.studio-settings')
        .withRules(['heading-order'])
        .analyze()
    ).violations,
  ).toEqual([])
  await page.getByLabel('LoRA 2 模型強度').fill('0.45')
  await page.getByLabel('LoRA 2 CLIP 強度').fill('0.65')
  await page.getByRole('button', { name: '上移 LoRA 2' }).click()
  await expect(page.getByLabel('LoRA 1 模型強度')).toHaveValue('0.45')
  await expect(page.getByLabel('LoRA 1 CLIP 強度')).toHaveValue('0.65')
  await page.getByLabel('啟用 LoRA 1').uncheck()
  await expect(summary).toContainText('啟用 1 / 2')
  await page.getByRole('button', { name: '移除 LoRA 1' }).click()
  await expect(summary).toContainText('啟用 1 / 1')
  for (const name of ['two', 'three', 'four']) {
    await page.locator('#creation-lora').selectOption(name)
    await page.getByRole('button', { name: '加入 LoRA' }).click()
  }
  await expect(page.locator('#creation-lora')).toBeDisabled()
  await page.getByLabel('LoRA 3 CLIP 強度').fill('-0.6')
  await page.getByRole('button', { name: '完成編輯' }).click()
  await expect(page.getByRole('button', { name: '新增 LoRA' })).toBeDisabled()
  const third = page.getByRole('button', { name: '編輯 LoRA 3 three' })
  await expect(third).toContainText('CLIP -0.6')
  await third.press('Enter')
  await expect(page.getByLabel('LoRA 3 模型強度')).toBeFocused()
  await page.getByLabel('LoRA 3 CLIP 強度').fill('0')
  await page.keyboard.press('Escape')
  await expect(third).toContainText('CLIP -0.6')
  await expect(third).toBeFocused()
})

test('sampling is cancellable across styles and Ctrl+Enter submits one exact request', async ({
  page,
  request,
}, info) => {
  const before = (await (await request.get('/qa/state')).json()).prompts
  const posts: unknown[] = []
  let release = () => {}
  const hold = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/generate', async (route) => {
    posts.push(route.request().postDataJSON())
    await hold
    await route.continue()
  })
  await page.goto('/#/studio/checkpoint')
  await chooseCheckpoint(page, demo)
  const prompt = page.locator('#draft-prompt')
  await prompt.fill('still life')
  await page.getByRole('button', { name: '隨機產生 Seed' }).click()
  await expect(quickSeed(page)).not.toHaveValue('0')
  await quickSeed(page).fill('18446744073709551616')
  await expect(generate(page)).toBeDisabled()
  await page.keyboard.press('Control+Enter')
  await quickSeed(page).fill(maxSeed)
  await expect(generate(page)).toBeEnabled()
  const trigger = page.locator('.sampling-trigger')
  const drawer = page.getByRole('dialog', { name: '取樣設定' })
  const steps = await page.locator('#steps').inputValue()
  await trigger.click()
  await drawer.getByLabel('步數').fill('999')
  await page.keyboard.press('Control+Enter')
  await page.keyboard.press('Escape')
  await expect(page.locator('#steps')).toHaveValue(steps)
  await expect(page.locator('dialog.sampling-drawer')).toHaveCount(0)
  await trigger.click()
  await drawer.getByLabel('步數').fill('151')
  const apply = drawer.getByRole('button', { name: '套用取樣設定' })
  await expect(apply).toBeDisabled()
  await drawer.getByLabel('步數').fill('26')
  await drawer.getByLabel('CFG').fill('5.5')
  await drawer.getByLabel('取樣器').selectOption('dpmpp_2m')
  await drawer.getByLabel('排程器').selectOption('karras')
  await drawer.getByRole('button', { name: '完整模式' }).click()
  await drawer.getByRole('button', { name: '切換至淺色' }).click()
  await expect(drawer.getByLabel('步數')).toHaveValue('26')
  await page.screenshot({ path: info.outputPath('sampling.png') })
  expect(
    (
      await new AxeBuilder({ page })
        .include('.sampling-drawer[open]')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze()
    ).violations,
  ).toEqual([])
  await apply.click()
  await expect(page.locator('#seed')).toHaveValue(maxSeed)
  await expect(page.locator('.sampling-links')).toContainText('26 步 · CFG 5.5')
  await expect(generate(page)).toBeEnabled()
  await prompt.focus()
  await prompt.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true, repeat: true })
  await prompt.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true })
  await prompt.dispatchEvent('compositionstart')
  await page.keyboard.press('Control+Enter')
  await prompt.dispatchEvent('compositionend')
  await expect(generate(page)).toBeEnabled()
  expect(posts).toHaveLength(0)
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/api/generate') && r.request().method() === 'POST',
  )
  try {
    await prompt.press('Control+Enter')
    await expect.poll(() => posts.length).toBe(1)
    await page.keyboard.press('Control+Enter')
    expect(posts[0]).toMatchObject({
      seed: maxSeed,
      steps: 26,
      cfg: 5.5,
      sampler_name: 'dpmpp_2m',
      scheduler: 'karras',
      prompt: 'still life',
    })
  } finally {
    release()
  }
  const result = await response
  expect(result.ok(), await result.text()).toBe(true)
  await expect
    .poll(async () => (await (await request.get('/qa/state')).json()).prompts)
    .toBe(before + 1)
  expect(posts).toHaveLength(1)
})

test('both styles reach the sixteen recipes and both style tasks without a submission', async ({
  page,
  request,
}) => {
  const before = (await (await request.get('/qa/state')).json()).prompts
  await page.goto('/#/studio/checkpoint')
  await page.getByRole('button', { name: '起始配方', exact: true }).click()
  for (const style of ['簡潔模式', '完整模式']) {
    await topbar(page).getByRole('button', { name: style }).click()
    const models = page.getByRole('group', { name: '起始配方', exact: true }).getByRole('button')
    await expect(models).toHaveCount(4)
    await expect(page.getByRole('group', { name: '畫風控制任務' }).getByRole('button')).toHaveCount(
      2,
    )
    const labels = new Set<string>()
    for (const model of await models.all()) {
      await model.click()
      await expect(model).toHaveAttribute('aria-pressed', 'true')
      const choices = page.getByRole('group', { name: '模型內的起始配方' }).getByRole('button')
      for (const label of await choices.allTextContents()) labels.add(label.trim())
    }
    expect(labels.size).toBe(16)
  }
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
})

test('a shortcut cannot retry an unconfirmed submission or activate the hidden editor', async ({
  page,
}) => {
  await page.goto('/#/studio/checkpoint')
  await chooseCheckpoint(page, demo)
  await page.locator('#draft-prompt').fill('pending request')
  const requests: string[] = []
  await page.route(/\/api\/.*generate$/, async (route) => {
    requests.push(route.request().url())
    await route.abort()
  })
  await generate(page).click()
  const recovery = page.getByRole('button', { name: '恢復原提交請求', exact: true })
  await expect(recovery).toBeEnabled()
  await recovery.press('Control+Enter')
  await expect(recovery).toBeEnabled()
  await switchArchitecture(page, 'FLUX.1 [schnell]')
  await menu(page).selectOption('image')
  await expect(page.locator('#flux-extension-kind')).toBeVisible()
  await page.keyboard.press('Control+Enter')
  await switchArchitecture(page, 'Checkpoint／SDXL')
  await expect(recovery).toBeEnabled()
  expect(requests).toHaveLength(1)
})

test('the Krea 2 form uses the exact fixed seed and ignores Ctrl+Enter in the task drawer', async ({
  page,
  request,
}) => {
  await request.post('/qa/krea2')
  try {
    await page.goto('/#/studio/krea2')
    const studio = page.getByRole('region', { name: 'Krea 2 創作工作台' })
    await studio.getByRole('textbox', { name: '實際生成提示詞' }).fill('Blue ceramic teapot')
    await studio.getByLabel('Seed 模式').selectOption({ label: '固定' })
    const seed = studio.getByLabel('固定 seed')
    await seed.fill(maxSeed)
    const button = studio.getByRole('button', { name: '生成一張' })
    await expect(button).toBeEnabled()
    const posts: unknown[] = []
    page.on('request', (req) => {
      if (req.url().endsWith('/api/krea2/generate') && req.method() === 'POST')
        posts.push(req.postDataJSON())
    })
    await page.getByRole('button', { name: /任務抽屜/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Control+Enter')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(button).toBeEnabled()
    expect(posts).toHaveLength(0)
    const response = page.waitForResponse((r) => r.url().endsWith('/api/krea2/generate'))
    await seed.press('Control+Enter')
    const result = await response
    expect(result.ok(), await result.text()).toBeTruthy()
    expect(posts).toEqual([expect.objectContaining({ seed: maxSeed })])
  } finally {
    await request.post('/qa/krea2?enabled=false')
  }
})

test('Ctrl+Enter invokes only the visible FLUX editor when both are mounted', async ({
  page,
  request,
}) => {
  await request.post('/qa/flux-extensions')
  try {
    const posts: string[] = []
    await page.route(/\/api\/flux\/.*generate$/, async (route) => {
      posts.push(new URL(route.request().url()).pathname)
      await route.abort()
    })
    await page.goto('/#/studio/flux')
    await page.getByRole('button', { name: 'FLUX LoRA／圖生圖', exact: true }).click()
    const prompt = page.locator('#flux-extension-prompt')
    await prompt.fill('A ceramic teapot')
    await expect(generate(page)).toBeEnabled()
    await prompt.press('Control+Enter')
    await expect(page.getByRole('button', { name: '恢復原提交請求' })).toBeEnabled()
    expect(posts).toEqual(['/api/flux/extensions/generate'])
  } finally {
    await request.post('/qa/flux-extensions?enabled=false')
  }
})

test('model covers and favorites follow the exact catalog entry across sync, engine, picker and reload', async ({
  page,
  request,
}, info) => {
  const { artwork_id } = await (await request.get('/qa/state')).json()
  const [job] = await (await request.post('/qa/studio-results')).json()
  try {
    const second = (await (await request.post('/api/jobs/' + job.id + '/artworks')).json())
      .imported[0]
    await page.goto('/#/models')
    const panel = page.locator('#models-panel-checkpoint')
    const card = panel.locator('.model-card').filter({ hasText: demo })
    const cover = card.locator('.cover-image')
    const star = card.locator('.mark-model')
    const dialog = page.getByRole('dialog', { name: '從作品庫設定封面' })
    await page.getByRole('button', { name: '卡片', exact: true }).click()
    await expect(cover.locator('img')).toBeVisible()
    await cover.click()
    await dialog.getByText('移除封面').click()
    await expect(cover.locator('svg')).toBeVisible()
    for (const id of [second.id, artwork_id]) {
      await cover.click()
      const { title } = await (await request.get('/api/artworks/' + id)).json()
      await dialog.getByRole('searchbox', { name: '搜尋作品' }).fill(title)
      await dialog.getByRole('button', { name: '搜尋', exact: true }).click()
      await dialog.locator('img[src*="' + id + '"]').click()
      await expect(cover.locator('img')).toHaveAttribute(
        'src',
        '/api/artworks/' + id + '/image?thumbnail=true&cover=true',
      )
    }
    await star.click()
    await panel.getByText('只看常用').click()
    await expect(panel.locator('.model-card')).toHaveCount(1)
    await topbar(page).getByRole('button', { name: '完整模式' }).click()
    await expect(panel.locator('.model-card')).toHaveCount(1)
    await topbar(page).getByRole('button', { name: '簡潔模式' }).click()
    await page.screenshot({ path: info.outputPath('model-cover.png') })
    await card.getByText('套用到創作').click()
    await expect(page.locator('.model-thumb img')).toHaveAttribute('src', new RegExp(artwork_id))
    await page.reload()
    await expect(page.locator('.model-thumb img')).toHaveAttribute('src', new RegExp(artwork_id))
    await page.goto('/#/models')
    await page.getByRole('button', { name: '同步Checkpoint清單' }).click()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    for (const patch of [
      { engine_url: 'http://localhost:9999' },
      { source_url: 'https://example.org/different' },
      { sha256: 'd'.repeat(64) },
    ]) {
      await page.route('**/api/models', async (route) => {
        const response = await route.fetch()
        const data = await response.json()
        if (patch.engine_url) data.engine_url = patch.engine_url
        else
          Object.assign(
            data.models.find((model: { name: string }) => model.name === demo),
            patch,
          )
        await route.fulfill({ json: data })
      })
      await page.reload()
      await expect(star).toHaveAttribute('aria-pressed', 'false')
      await expect(cover.locator('img[src*="' + artwork_id + '"]')).toHaveCount(0)
      await page.unroute('**/api/models')
    }
    await page.route('**/api/artworks/' + artwork_id + '/image?*', (r) => r.abort())
    await page.reload()
    await expect(cover.locator('svg')).toBeVisible()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await panel.getByText('只看常用').click()
    await star.click()
    await expect(panel.locator('.model-card')).toHaveCount(0)
    await panel.getByText('清除篩選').click()
    await expect(card).toBeVisible()
  } finally {
    await request.post('/qa/studio-results/reset')
  }
})

test('library components apply to their own workflow without generating', async ({
  page,
  request,
}) => {
  const before = (await (await request.get('/qa/state')).json()).prompts
  const { engine_url } = await (await request.get('/api/models')).json()
  await request.post('/qa/simple-style')
  try {
    await request.post('/api/controlnets/sync', { data: { engine_url } })
    for (const [tab, selector] of [
      ['LoRA', '.lora-section summary'],
      ['結構控制', '#control-model'],
      ['元件', '#reference-ipadapter, #reference-clip_vision'],
    ] as const) {
      await page.goto('/#/models')
      await page.getByRole('tab', { name: tab, exact: true }).click()
      const panel = page.getByRole('tabpanel').filter({ visible: true })
      const row = panel
        .locator('.model-entry')
        .filter({ has: page.getByRole('button', { name: '套用到創作', disabled: false }) })
        .first()
      const name = await row.locator('h3').innerText()
      await row.getByRole('button', { name: '套用到創作' }).click()
      if (tab === 'LoRA') await expect(page.locator(selector)).toContainText('啟用 1 / 1')
      else
        await expect
          .poll(() =>
            page
              .locator(selector)
              .evaluateAll((items) => items.map((e) => (e as HTMLSelectElement).value)),
          )
          .toContain(name)
    }
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
  } finally {
    await request.post('/qa/simple-style?enabled=false')
  }
})

test('UX16 draft shortcuts and reset isolate the current workflow and keep saved drafts and results', async ({
  page,
  request,
}, info) => {
  const initial = await (await request.get('/qa/state')).json()
  await request.post('/qa/studio-results?registered=true')
  try {
    await page.goto('/#/studio/checkpoint')
    const prompt = page.locator('#draft-prompt')
    await chooseCheckpoint(page, demo)
    await prompt.fill('stored text')
    const tools = page.locator('#workflow-tools')
    await expect(tools.getByRole('button')).toHaveCount(3)
    await tools.getByRole('button', { name: '草稿與設定交換' }).click()
    const drafts = page.locator('.draft-shortcuts')
    const save = async (name: string) => {
      const response = page.waitForResponse(
        (r) => r.url().endsWith('/api/drafts') && r.request().method() === 'POST',
      )
      await drafts.getByRole('button', { name }).click()
      const result = await response
      expect(result.ok()).toBeTruthy()
      return result.json()
    }
    const record = await save('保存目前草稿')
    await prompt.fill('stored copy')
    const copy = await save('另存副本')
    expect(copy.id).not.toBe(record.id)
    await drafts.getByLabel('載入草稿').selectOption(record.id)
    await expect(prompt).toHaveValue('stored text')
    await page.locator('.studio-tools > summary').click()
    await prompt.fill('keep this text')
    await menu(page).selectOption('image')
    await prompt.fill('only redraw')
    await quickSeed(page).fill(maxSeed)
    await page.locator('#image-asset').click()
    const assets = page.locator('.asset-picker')
    await assets.locator('.asset-options button').first().click()
    await assets.getByRole('button', { name: '確認選取' }).click()
    await expect(assets).toBeHidden()
    await expect(page.locator('#image-asset')).not.toHaveJSProperty('value', '')
    const image = await page.locator('#image-asset').getAttribute('value')
    await menu(page).selectOption('text')
    await expect(prompt).toHaveValue('keep this text')
    await menu(page).selectOption('image')
    await expect(page.locator('#image-asset')).toHaveJSProperty('value', image)
    const reset = tools.getByRole('button', { name: '還原設定' })
    await reset.click()
    const dialog = page.getByRole('dialog', { name: '還原目前流程設定' })
    await expect(dialog).toContainText('輸入圖')
    await dialog.getByRole('button', { name: '取消' }).click()
    await expect(prompt).toHaveValue('only redraw')
    await expect(quickSeed(page)).toHaveValue(maxSeed)
    const result = page.locator('.recent-results img').first()
    await expect(result).toBeVisible()
    const src = await result.getAttribute('src')
    await reset.click()
    await page.screenshot({ path: info.outputPath('reset.png') })
    await dialog.getByRole('button', { name: '確認還原' }).click()
    await expect(menu(page)).toHaveValue('image')
    await expect(prompt).toHaveValue('')
    await expect(quickSeed(page)).toHaveValue('0')
    await expect(page.locator('#image-asset')).toHaveJSProperty('value', '')
    await expect(result).toHaveAttribute('src', src!)
    await menu(page).selectOption('text')
    await expect(prompt).toHaveValue('keep this text')
    expect(await (await request.get('/api/drafts')).json()).toEqual(
      expect.arrayContaining([record, copy]),
    )
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(initial.prompts)
  } finally {
    await request.post('/qa/studio-results/reset')
  }
})

test('UX16 model card preserves redraw settings and rejects unavailable, ambiguous and unregistered choices', async ({
  page,
}) => {
  await page.route('**/api/models', async (route) => {
    const r = await route.fetch()
    const data = await r.json()
    data.models.push(
      ...[
        { name: 'missing', listed: false, architecture: 'sdxl' },
        { name: 'unknown', listed: true, architecture: 'unknown' },
        ...['a', 'b'].map((ch) => ({
          name: 'duplicate',
          listed: true,
          architecture: 'sdxl',
          sha256: ch.repeat(64),
        })),
      ],
    )
    await route.fulfill({ json: data })
  })
  await page.goto('/#/studio/checkpoint')
  await menu(page).selectOption('image')
  const card = page.locator('#draft-model')
  await page.getByRole('button', { name: '4:3', exact: true }).click()
  await page.locator('.sampling-trigger').click()
  const sampling = page.locator('.sampling-drawer')
  await sampling.getByLabel('寬度').fill('999')
  await expect(sampling.getByRole('button', { name: '套用取樣設定' })).toBeDisabled()
  await sampling.getByLabel('寬度').fill('896')
  await sampling.getByRole('button', { name: '取消' }).click()
  await expect(page.locator('#width')).toHaveValue('1152')
  await page.locator('.sampling-trigger').click()
  await sampling.getByLabel('寬度').fill('896')
  await sampling.getByLabel('步數').fill('25')
  await sampling.getByRole('button', { name: '套用取樣設定' }).click()
  await expect(page.locator('.size-presets button[aria-pressed=true]')).toHaveCount(0)
  await expect(page.locator('.size-summary')).toContainText('0.77 MP · 自訂')
  await expect(page.locator('.size-presets-label').first()).toContainText('896 × 864')
  await expect(card).toBeEnabled()
  await card.press('Space')
  const picker = page.locator('.checkpoint-picker')
  await expect(picker.locator('.picker-options button[value=duplicate]:disabled')).toHaveCount(2)
  await expect(picker.locator('button[value=missing]')).toBeDisabled()
  await expect(picker.locator('button[value=unknown]')).toBeDisabled()
  await picker.locator('button[value="demo.safetensors"]').click()
  await expect(picker.getByRole('button', { name: '套用模型與預設' })).toHaveCount(0)
  await picker.getByRole('button', { name: '只換模型' }).click()
  await expect(card).toBeFocused()
  await expect(page.locator('#width')).toHaveValue('896')
  await expect(page.locator('#steps')).toHaveValue('25')
})

test('UX16 shortcuts return after switching style with field errors and resetting each specialized editor', async ({
  page,
  request,
}) => {
  const before = await (await request.get('/qa/state')).json()
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /NotFoundError|TypeError/.test(msg.text()))
      errors.push(msg.text())
  })
  await page.goto('/#/studio/checkpoint')
  for (const mode of ['text', 'image', 'control', 'inpaint', 'reference']) {
    if (mode !== 'text') await menu(page).selectOption(mode)
    const field = page.locator(
      '#' + (['text', 'image'].includes(mode) ? 'draft' : mode) + '-prompt',
    )
    await field.fill('unsaved ' + mode)
    await topbar(page).getByRole('button', { name: '完整模式' }).click()
    await expect(page.locator('select[data-preflight-field=checkpoint]')).toBeVisible()
    await topbar(page).getByRole('button', { name: '簡潔模式' }).click()
    await expect(field).toHaveValue('unsaved ' + mode)
    await page.locator('#workflow-tools').getByRole('button', { name: '還原設定' }).click()
    await page.getByRole('button', { name: '確認還原' }).click()
    await expect(field).toHaveValue('')
    await expect(menu(page)).toHaveValue(mode)
  }
  expect(errors).toEqual([])
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts)
})

test('UX16 reset targets only the active FLUX editor or Krea 2 and leaves fixed settings locked', async ({
  page,
  request,
}) => {
  const before = await (await request.get('/qa/state')).json()
  await request.post('/qa/flux-extensions')
  await request.post('/qa/krea2')
  const tools = page.locator('#workflow-tools')
  const reset = async () => {
    await tools.getByRole('button', { name: '還原設定' }).click()
    await page.getByRole('button', { name: '確認還原' }).click()
  }
  try {
    await page.goto('/#/studio/flux')
    const text = page.locator('#flux-prompt')
    await text.fill('base text')
    await page.getByRole('button', { name: 'FLUX LoRA／圖生圖', exact: true }).click()
    const prompt = page.locator('#flux-extension-prompt')
    const kind = page.locator('#flux-extension-kind')
    await prompt.fill('style')
    await kind.selectOption('image')
    await prompt.fill('source')
    await expect(page.locator('.sampling-trigger:visible')).toHaveCount(0)
    await expect(tools.getByRole('button')).toHaveCount(3)
    await kind.selectOption('lora')
    await expect(prompt).toHaveValue('style')
    await reset()
    await expect(prompt).toHaveValue('')
    await kind.selectOption('image')
    await expect(prompt).toHaveValue('source')
    await expect(page.locator('.fixed-output-size:visible')).toContainText('512 × 512')
    await menu(page).selectOption('text')
    await expect(text).toHaveValue('base text')
    await reset()
    await expect(text).toHaveValue('')
    await menu(page).selectOption('image')
    await expect(prompt).toHaveValue('source')
    await switchArchitecture(page, 'Krea 2 Turbo')
    await page.locator('#krea-prompt').fill('mountain')
    await page.getByLabel('Seed 模式').selectOption({ label: '固定' })
    await page.getByLabel('固定 seed').fill(maxSeed)
    await tools.getByRole('button', { name: 'Krea 2 草稿' }).click()
    await expect(page.locator('.krea-drafts')).toContainText('尚不支援一般設定交換')
    await tools.getByRole('button', { name: '相容性與實測' }).click()
    await expect(page.locator('.studio-validation summary:visible')).toBeFocused()
    await expect(page.locator('.sampling-trigger:visible')).toHaveCount(0)
    await reset()
    await expect(page.locator('#krea-prompt')).toHaveValue('')
    await expect(page.getByLabel('Seed 模式')).toHaveValue('true')
    await switchArchitecture(page, 'FLUX.1 [schnell]')
    await expect(prompt).toHaveValue('source')
    await reset()
    await expect(prompt).toHaveValue('')
    await expect(menu(page)).toHaveValue('image')
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts)
  } finally {
    await request.post('/qa/krea2?enabled=false')
    await request.post('/qa/flux-extensions?enabled=false')
  }
})
