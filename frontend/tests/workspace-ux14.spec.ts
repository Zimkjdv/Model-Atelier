import { chooseSourceImage, chooseCheckpoint } from './checkpoint-studio'
import { test, expect, type Page, type TestInfo } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile, writeFile } from 'node:fs/promises'

const screens = [
  ['studio/checkpoint', '.result-viewport img'],
  ['models', '.model-card .cover-image'],
  ['assets', '.asset-cover'],
  ['gallery', '.artwork-card'],
  ['experiments', '.experiment-workspace'],
  ['training', '.training-tabs'],
  ['system', '.system-verdict'],
  ['settings', '#settings-panel-connection'],
] as const
const sizes = [
  [1440, 900],
  [1280, 800],
  [1920, 1080],
] as const
const recent = [
  'sunset',
  'pony-city',
  'animagine-kimono',
  'pony',
  'animagine-adventurer',
  'pony-station',
  'pony-cat',
  'flux',
  'animagine',
]
const styles = ['簡潔模式', '完整模式']
const top = (page: Page) => page.locator('.app-topbar')
const generate = (page: Page) => page.getByRole('button', { name: '生成圖片', exact: true })

// Only the visual comparison uses UX03 sample media and display metadata.
// The end-to-end test uses the actual fixture APIs, including the output bytes.
async function referenceContent(page: Page, jobs: { id: string }[]) {
  const html = await readFile('../docs/ui-redesign/atelier-preview-v3.html', 'utf8')
  const data = JSON.parse(
    html.match(/<script type="application\/json" id="images">(.+?)<\/script>/)![1],
  )
  const pictures = new Map(jobs.map(({ id }, index) => [id, recent[index]]))
  const manifest = await Promise.all(
    ['animagine-xl-4.0-opt', 'pony-v6-xl'].map(async (name) =>
      JSON.parse(await readFile('../models/' + name + '.json', 'utf8')),
    ),
  )
  await page.route('**/api/models', async (route) => {
    const response = await route.fetch()
    const catalog = await response.json()
    const models = manifest.map((item, i) => ({
      ...catalog.models[0],
      name: i ? 'Pony Diffusion V6 XL' : 'Animagine XL 4.0 Opt',
      architecture: 'sdxl',
      notes: i ? '風景、城市與人物場景插畫。' : '日系動漫人物、細緻表情與光影。',
      sha256: item.sha256,
      version: item.version,
    }))
    await route.fulfill({ response, json: { ...catalog, models, selected: models[0].name } })
  })
  await page.route('**/api/models/profile?*', async (route) => {
    const url = new URL(route.request().url())
    const name = url.searchParams.get('name')
    url.searchParams.set('name', 'demo.safetensors')
    const response = await route.fetch({ url: url.href })
    await route.fulfill({ response, json: { ...(await response.json()), name } })
  })
  const assets = [
    'animagine-adventurer',
    'flux',
    'pony-station',
    'animagine-kimono',
    'animagine',
    'pony-cat',
    'flux-island',
    'pony-traveler',
    'flux-workshop',
  ]
  const dimensions = await page.evaluate(
    async (urls) =>
      Promise.all(
        urls.map(async (url) => {
          const bytes = await (await fetch(url)).blob()
          const bitmap = await createImageBitmap(bytes)
          const result = { width: bitmap.width, height: bitmap.height, size: bytes.size }
          bitmap.close()
          return result
        }),
      ),
    assets.map((key) => data[key] as string),
  )
  await page.route('**/api/library/assets?*', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    const items = assets.map((key, index) => {
      const id = index ? '00000000-0000-4000-8000-00000000000' + index : body.items[0].id
      pictures.set(id, key)
      return {
        ...body.items[0],
        ...dimensions[index],
        id,
        title: index ? key : '森林旅人',
        purpose: 'character',
      }
    })
    await route.fulfill({
      response,
      json: { ...body, items, total: items.length, next_cursor: null },
    })
  })
  await page.route('**/api/jobs/*/results', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[3]
    if (!pictures.has(id) || jobs[0].id === id) return route.continue()
    const response = await route.fetch()
    const body = await response.json()
    Object.assign(body.items[0], { artwork_id: id, saved: true, thumbnail_available: true })
    await route.fulfill({ response, json: body })
  })
  await page.route(/\/api\/(artworks|assets|jobs)\/[^/]+\/(results\/0\/)?image(\?|$)/, (route) => {
    const key = pictures.get(new URL(route.request().url()).pathname.split('/')[3])
    return key
      ? route.fulfill({
          contentType: 'image/webp',
          body: Buffer.from(data[key].split(',')[1], 'base64'),
        })
      : route.continue()
  })
}

async function settle(page: Page) {
  await page.mouse.move(0, 0)
  await page.evaluate(async () => {
    window.scrollTo(0, 0)
    await document.fonts.ready
    await Promise.all(
      Array.from(document.images)
        .filter((img) => img.getBoundingClientRect().top < innerHeight && img.clientWidth)
        .map((img) => img.decode().catch(() => {})),
    )
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
}

async function capture(page: Page, info: TestInfo, name: string, selector: string) {
  await settle(page)
  const geometry = await page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const x = rect.x + rect.width / 2,
        y = rect.y + rect.height / 2
      const front = document.elementFromPoint(x, y)
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        visible: !!front && (el.contains(front) || front.contains(el)),
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      }
    })
  await page.screenshot({
    path: info.outputPath(name + '.jpg'),
    quality: 88,
    animations: 'disabled',
  })
  const a11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  const issues = a11y.violations.map((rule) => ({
    id: rule.id,
    nodes: rule.nodes.map((node) => [node.target.join(' '), node.failureSummary]),
  }))
  expect.soft(geometry.overflow, name).toBeLessThanOrEqual(1)
  expect.soft(geometry.visible, name).toBe(true)
  expect.soft(issues, name).toEqual([])
  return { name, ...geometry, issues }
}

test('UX14 desktop matrix across eight workspaces with the same fixture', async ({
  page,
  request,
}, info) => {
  test.setTimeout(270000)
  page.setDefaultTimeout(8000)
  const rows = []
  await request.post('/qa/engine/success')
  await request.post('/qa/simple-creation')
  await request.post('/api/engine/capabilities/sync')
  const jobs = await (await request.post('/qa/studio-results?registered=true')).json()
  try {
    await referenceContent(page, jobs)
    for (const [path, selector] of screens) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/#/' + path)
      await expect(page.locator(selector).first()).toBeVisible()
      await top(page).getByRole('button', { name: styles[0] }).click()
      if (path === 'models') await page.getByRole('button', { name: '卡片', exact: true }).click()
      if (path === 'studio/checkpoint') {
        await chooseCheckpoint(page, 'Animagine XL 4.0 Opt')
        await page
          .locator('#draft-prompt')
          .fill(
            'A young woman with windswept hair overlooking a seaside town at sunset, glowing clouds, distant mountains, cinematic lighting, detailed anime illustration',
          )
        const negative = page.locator('.studio-option summary', { hasText: '負面提示詞' })
        await negative.click()
        await page
          .locator('#draft-negative')
          .fill('low quality, blurry, text, watermark, signature')
        await negative.click()
        await page.getByRole('button', { name: '16:9', exact: true }).click()
        await page.locator('.quick-seed:visible input').fill('284718635')
        await page.locator('.sampling-trigger').click()
        const drawer = page.getByRole('dialog', { name: '取樣設定' })
        await drawer.getByLabel('步數').fill('28')
        await drawer.getByLabel('CFG').fill('5')
        await drawer.getByLabel('取樣器').selectOption('euler_ancestral')
        await drawer.getByRole('button', { name: '套用取樣設定' }).click()
        await expect(page.locator('.recent-results img')).toHaveCount(9)
      }
      for (const [index, style] of styles.entries()) {
        await top(page).getByRole('button', { name: style }).click()
        for (const theme of ['dark', 'light']) {
          if ((await page.locator('html').getAttribute('data-theme')) !== theme)
            await top(page)
              .getByRole('button', { name: /切換至[深淺]色/ })
              .click()
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
          for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height })
            const suffix = width + '-' + (index ? 'advanced' : 'essential') + '-' + theme
            rows.push(await capture(page, info, path.split('/')[0] + '-' + suffix, selector))
            if (!index && path === 'studio/checkpoint') {
              for (const item of [
                generate(page),
                page.locator('.canvas-actions'),
                page.locator('.recent-results'),
                page.locator('.model-thumb img'),
              ])
                await expect.soft(item, suffix).toBeInViewport({ ratio: 0.95, timeout: 800 })
            }
            if (!index && path === 'models') {
              const cards = page.locator('.model-card')
              await expect(cards).toHaveCount(2)
              const boxes = await cards.evaluateAll((items) =>
                items.map((item) => item.getBoundingClientRect().top),
              )
              expect.soft(boxes[0]).toBeCloseTo(boxes[1])
              await expect(cards.getByRole('button', { name: '編輯資料' })).toHaveCount(2)
              await expect(cards.locator('.model-details[open]')).toHaveCount(0)
              for (const item of await cards
                .locator('.mark-model,.model-entry-action button,button:has-text("編輯資料")')
                .all())
                await expect.soft(item, suffix).toBeInViewport({ ratio: 0.95, timeout: 800 })
            }
            if (!index && theme === 'dark' && path === 'assets') {
              const opener = page.locator('.asset-cover').first()
              const before = await page.evaluate(() => scrollY)
              await opener.press('Enter')
              const dialog = page.locator('.asset-dialog[open]')
              await expect(dialog.locator('.asset-shortcuts button')).toHaveCount(6)
              await expect(dialog.locator('.asset-technical-details')).not.toHaveAttribute(
                'open',
                '',
              )
              const grid = dialog.locator('.asset-detail-grid')
              expect(
                await grid.evaluate(
                  (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
                ),
              ).toBe(1)
              await expect(dialog.locator('.asset-shortcuts button').last()).toBeInViewport({
                ratio: 1,
              })
              rows.push(await capture(page, info, 'asset-' + suffix, '.asset-detail-canvas img'))
              await page.keyboard.press('Escape')
              await expect(opener).toBeFocused()
              expect.soft(await page.evaluate(() => scrollY)).toBe(before)
            }
          }
        }
      }
    }
    expect(new Set(rows.map((row) => row.name)).size).toBe(99)
  } finally {
    await writeFile(info.outputPath('matrix.json'), JSON.stringify(rows, null, 2))
    await request.post('/qa/studio-results/reset')
    await request.post('/qa/simple-creation?enabled=false')
    await request.post('/qa/engine/uncertain')
    await request.post('/api/engine/capabilities/sync')
  }
})

const fields = [
  'draft-model',
  'checkpoint-workflow',
  'draft-prompt',
  'draft-negative',
  'draft-title',
  'width',
  'height',
  'image-asset',
  'image-resize',
  'image-denoise',
  'seed',
  'steps',
  'cfg',
  'sampler',
  'scheduler',
] as const
async function snapshot(page: Page) {
  return page.evaluate((ids) => {
    const read = (el: Element | null) => {
      if (!(
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLButtonElement ||
        el instanceof HTMLTextAreaElement
      ))
        throw new Error('Missing form field')
      return el.value
    }
    return {
      ...(Object.fromEntries(ids.map((id) => [id, read(document.getElementById(id))])) as Record<
        (typeof fields)[number],
        string
      >),
      loras: Array.from(document.querySelectorAll('.lora-item'), (row) => ({
        name: row.querySelector('h3')?.textContent?.slice(3),
        enabled: row.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked,
        strength_model: Number(read(row.querySelector('[id^=lora-model-strength]'))),
        strength_clip: Number(read(row.querySelector('[id^=lora-clip-strength]'))),
      })),
    }
  }, fields)
}

async function roundTrip(page: Page, verify: () => Promise<void>) {
  const initial = (await page.locator('html').getAttribute('data-ui')) === 'essential' ? 0 : 1
  const url = page.url()
  for (const i of [1 - initial, initial]) {
    const toggle = top(page).getByRole('button', { name: styles[i] })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(url)
    await verify()
  }
}
async function reveal(page: Page, id: string) {
  const input = page.locator('#' + id)
  for (let depth = 0; depth < 6 && (await input.isHidden()); depth++) {
    const opener = page
      .locator('details:not([open])')
      .filter({ has: input })
      .first()
      .locator(':scope > summary')
    await opener.click()
  }
  await expect(input).toBeVisible()
  return input
}

test('UX14 two explicit image submissions keep the same draft through import, comparison and restoration', async ({
  page,
  request,
}, info) => {
  test.setTimeout(90000)
  page.setDefaultTimeout(6000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const initial = await (await request.get('/qa/state')).json()
  const posts: string[] = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/(generate|stop|cancel)$/.test(req.url()))
      posts.push(new URL(req.url()).pathname)
  })
  await request.post('/qa/engine/success')
  expect((await request.post('/qa/simple-style?pair=true')).ok()).toBeTruthy()
  await request.post('/qa/simple-creation')
  await request.post('/api/engine/capabilities/sync')
  try {
    const nav = (name: string) =>
      page
        .getByRole('navigation', { name: '主要導覽' })
        .getByRole('button', { name, exact: true })
        .click()
    const model = 'demo.safetensors'
    await page.goto('/#/models')
    const card = page.locator('.model-card').filter({ hasText: model })
    await page.getByRole('button', { name: '卡片', exact: true }).click()
    await card.getByRole('button', { name: '編輯資料' }).click()
    const version = card.getByLabel('模型版本', { exact: true })
    await expect(version).toBeFocused()
    await version.fill('unsaved version')
    await roundTrip(page, async () => {
      await expect(version).toHaveValue('unsaved version')
    })
    await card.getByRole('button', { name: '取消', exact: true }).click()
    await card.getByRole('button', { name: '套用到創作' }).click()
    await roundTrip(page, async () => {
      await expect(page.locator('#draft-model')).toHaveJSProperty('value', model)
      await expect(page.locator('.model-profile')).toContainText('SDXL')
    })
    await nav('參考素材')
    await page.locator('[data-asset-cover="' + initial.asset_id + '"]').click()
    const asset = page.locator('.asset-dialog[open]')
    await asset.getByRole('button', { name: '編輯素材資料' }).click()
    const title = asset.getByLabel('素材名稱')
    await title.fill('unsaved source')
    for (const name of [styles[1], styles[0]]) {
      await asset.getByRole('button', { name }).click()
      await expect(title).toHaveValue('unsaved source')
    }
    await asset.getByRole('button', { name: '取消編輯' }).click()
    await page
      .locator('.asset-shortcuts')
      .getByRole('button', { name: '圖片重繪', exact: true })
      .click()
    await expect(page.locator('#image-asset')).toHaveJSProperty('value', initial.asset_id)
    await roundTrip(page, async () => {
      await expect(page.locator('#image-asset')).toHaveJSProperty('value', initial.asset_id)
      await expect(page.locator('#checkpoint-workflow')).toHaveValue('image2image')
    })
    const prompt = 'UX14 coastal hills at sunset'
    const negative = 'fog, rain'
    const seed = '18446744073709551615'
    await page.locator('#draft-prompt').fill(prompt)
    await (await reveal(page, 'draft-negative')).fill(negative)
    await (await reveal(page, 'draft-title')).fill('UX14 stored draft')
    await (await reveal(page, 'width')).fill('64')
    await page.locator('#height').fill('64')
    await (await reveal(page, 'image-denoise')).fill('0.65')
    await page.locator('.quick-seed:visible input').fill(seed)
    const sampler = page.getByRole('dialog', { name: '取樣設定' })
    await page.locator('.sampling-trigger').click()
    await sampler.getByLabel('步數').fill('26')
    await sampler.getByLabel('CFG').fill('5.5')
    await sampler.getByLabel('取樣器').selectOption('dpmpp_2m')
    await sampler.getByLabel('排程器').selectOption('karras')
    await sampler.getByRole('button', { name: '套用取樣設定' }).click()
    const first = 'pixel_art_lora_sdxl_comfy_v1.safetensors'
    const second = 'fixture-second.safetensors'
    await page.getByRole('button', { name: '新增 LoRA', exact: true }).click()
    for (const name of [first, second]) {
      await page.locator('#creation-lora').selectOption(name)
      await page.getByRole('button', { name: '加入 LoRA' }).click()
    }
    await page.getByLabel('LoRA 2 模型強度').fill('0.45')
    await page.getByLabel('LoRA 2 CLIP 強度').fill('0.65')
    await page.getByRole('button', { name: '上移 LoRA 2' }).click()
    await page.getByRole('button', { name: '完成編輯' }).click()
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/drafts') && r.request().method() === 'POST',
    )
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    const draft = await (await saved).json()
    expect(draft.title).toBe('UX14 stored draft')
    await page.locator('#draft-title').fill('UX14 unsaved title')
    const edited = await snapshot(page)
    expect(edited).toMatchObject({
      'draft-title': 'UX14 unsaved title',
      'draft-model': model,
      'draft-prompt': prompt,
      'draft-negative': negative,
      seed,
      width: '64',
      height: '64',
      steps: '26',
      cfg: '5.5',
      sampler: 'dpmpp_2m',
      scheduler: 'karras',
      'image-denoise': '0.65',
      loras: [{ name: second, strength_model: 0.45, strength_clip: 0.65 }, { name: first }],
    })
    const verify = async () => expect(await snapshot(page)).toEqual(edited)
    await roundTrip(page, verify)
    expect(posts).toEqual([])
    const submissions = []
    const ids: string[] = []
    for (const style of styles) {
      await top(page).getByRole('button', { name: style }).click()
      await verify()
      const submitted = page.waitForResponse('**/api/generate')
      await generate(page).click()
      const response = await submitted
      expect(response.ok(), await response.text()).toBeTruthy()
      const { request_id, ...settings } = response.request().postDataJSON()
      expect(settings).toMatchObject({
        checkpoint: model,
        prompt,
        negative_prompt: negative,
        seed,
        width: 64,
        height: 64,
        image_asset_id: initial.asset_id,
        loras: edited.loras,
        steps: 26,
        cfg: 5.5,
        sampler_name: 'dpmpp_2m',
        scheduler: 'karras',
        denoise: 0.65,
      })
      submissions.push(settings)
      const job = await response.json()
      expect(job.id).toBe(request_id)
      ids.push(job.id)
      await request.post('/api/jobs/' + job.id + '/refresh')
      const choice = page.locator('.stage-job-choice select')
      if (!(await choice.isVisible()))
        await page.getByRole('button', { name: '查看全部', exact: true }).click()
      await choice.selectOption(job.id)
      await expect(page.locator('.stage-job-choice select')).toHaveValue(job.id)
      await roundTrip(page, async () => {
        await verify()
        await expect(page.locator('.stage-job-choice select')).toHaveValue(job.id)
      })
    }
    expect(submissions[0]).toEqual(submissions[1])
    expect(new Set(ids).size).toBe(2)
    // Make a no-op restoration observable, including protection before accepting.
    await page.locator('#draft-prompt').fill('keep until confirmed')
    const pendingEdit = await snapshot(page)
    expect(pendingEdit).toEqual({ ...edited, 'draft-prompt': 'keep until confirmed' })
    await nav('作品庫')
    await page.getByRole('button', { name: '匯入任務結果' }).click()
    const artworkIds: string[] = []
    for (const id of ids) {
      await page.locator('#artwork-job').selectOption(id)
      await roundTrip(page, async () => {
        await expect(page.locator('#artwork-job')).toHaveValue(id)
      })
      const added = page.waitForResponse('**/api/jobs/' + id + '/artworks')
      await page.getByRole('button', { name: '匯入／補齊圖片' }).click()
      const item = (await (await added).json()).imported[0]
      expect(item.job_id).toBe(id)
      artworkIds.push(item.id)
    }
    const artwork = (id: string) =>
      page.locator('.artwork-card').filter({ has: page.locator('img[src*="' + id + '"]') })
    for (const id of artworkIds) await artwork(id).locator('.gallery-overlay.select').click()
    await page.getByRole('button', { name: '並排比較（2–4 張）', exact: true }).click()
    await roundTrip(page, async () => {
      const comparison = page.getByRole('region', { name: '作品並排比較', exact: true })
      await expect(comparison).toContainText('作品比較 · 2 / 4')
      for (const id of artworkIds)
        await expect(comparison.locator('img[src*="' + id + '"]')).toBeVisible()
    })
    await page.goBack()
    await artwork(artworkIds[0]).locator('.artwork-cover').click()
    await page
      .locator('.artwork-dialog')
      .getByRole('button', { name: /載入創作設定/ })
      .click()
    const replace = page.getByRole('button', { name: '捨棄變更並載入' })
    await expect(replace).toBeVisible()
    await roundTrip(page, async () => {
      await expect(replace).toBeVisible()
      expect(await snapshot(page)).toEqual(pendingEdit)
    })
    await replace.click()
    await expect(page.getByText(/作品設定已載入為新草稿/)).toBeVisible()
    const restored = await snapshot(page)
    expect(restored).toEqual(edited)
    const stored = (await (await request.get('/api/drafts')).json()).find(
      (record: { id: string }) => record.id === draft.id,
    )
    expect(stored.title).toBe('UX14 stored draft')
    await roundTrip(page, async () => expect(await snapshot(page)).toEqual(restored))
    expect(posts).toEqual(['/api/generate', '/api/generate'])
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(initial.prompts + 2)
    await writeFile(
      info.outputPath('journey.json'),
      JSON.stringify(
        { edited, submissions, ids, artworkIds, pendingEdit, restored, posts },
        null,
        2,
      ),
    )
  } finally {
    await request.post('/qa/simple-style?enabled=false')
    await request.post('/qa/simple-creation?enabled=false')
    await request.post('/qa/engine/uncertain')
    await request.post('/api/engine/capabilities/sync')
  }
})

test('UX14 the mask selection and unsaved paint survive both styles', async ({ page, request }) => {
  const state = await (await request.get('/qa/state')).json()
  await page.goto('/#/studio/inpaint')
  await chooseSourceImage(page, '#inpaint-source', state.asset_id)
  await (await reveal(page, 'inpaint-mask')).selectOption(state.mask_asset_id)
  const editor = page.getByRole('region', { name: '遮罩繪製', exact: true })
  await expect(editor.getByRole('button', { name: '筆刷', exact: true })).toBeEnabled()
  await editor.locator('summary').click()
  await editor.getByRole('button', { name: '中央區塊', exact: true }).click()
  const pixels = () => editor.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const original = await pixels()
  await roundTrip(page, async () => {
    await expect(page.locator('#inpaint-source')).toHaveJSProperty('value', state.asset_id)
    await expect(page.locator('#inpaint-mask')).toHaveValue(state.mask_asset_id)
    expect(await pixels()).toBe(original)
    await expect(editor.getByRole('button', { name: '復原', exact: true })).toBeEnabled()
  })
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts)
})

test('UX14 collapsed editors expose field errors and pending requests in both styles', async ({
  page,
}, info) => {
  await page.goto('/#/studio/checkpoint')
  await chooseCheckpoint(page, 'demo.safetensors')
  await page.locator('#draft-prompt').fill('Check the same request')
  await page.locator('.quick-seed:visible input').fill('18446744073709551616')
  for (const style of styles) {
    await top(page).getByRole('button', { name: style }).click()
    await page.getByRole('button', { name: '收合創作設定', exact: true }).click()
    await expect(page.locator('#draft-prompt')).toBeHidden()
    await expect(page.locator('.studio-settings .save-state:visible')).toContainText('未保存')
    const link = page
      .getByRole('group', { name: '需修正欄位' })
      .getByRole('button', { name: /Seed/i })
    await expect(link).toBeVisible()
    await expect(generate(page)).toBeDisabled()
    await link.press('Enter')
    await expect(page.locator('#seed')).toBeFocused()
  }
  await page.locator('#seed').fill('42')
  const ids: string[] = []
  await page.route('**/api/generate', (route) => {
    ids.push(route.request().postDataJSON().request_id)
    return route.abort()
  })
  await generate(page).click()
  const recover = page.getByRole('button', { name: '恢復原提交請求', exact: true })
  await expect(recover).toBeEnabled()
  await roundTrip(page, async () => {
    await expect(recover).toBeInViewport()
    await expect(page.locator('.preflight-feedback')).toContainText(ids[0])
    await page.keyboard.press('Control+Enter')
  })
  expect(ids).toHaveLength(1)
  await page.screenshot({ path: info.outputPath('pending.jpg') })
})

test('UX14 empty and failed drawer reads keep keyboard access and restore focus', async ({
  page,
}, info) => {
  let fail = false
  await page.route('**/api/library/jobs/overview?*', (route) =>
    fail
      ? route.fulfill({ status: 503, json: { detail: '暫時無法讀取任務清單' } })
      : route.fulfill({ json: { items: [], active_page: 1, active_total: 0, active_limit: 20 } }),
  )
  await page.goto('/#/system')
  const trigger = page.locator('.task-drawer-trigger')
  await trigger.press('Enter')
  const drawer = page.locator('.task-drawer[open]')
  await expect(drawer.locator('.no-tasks')).toBeVisible()
  await capture(page, info, 'drawer-empty', '.no-tasks')
  fail = true
  await drawer.getByRole('button', { name: '完整模式' }).press('Enter')
  await drawer.getByRole('button', { name: '更新任務清單' }).press('Enter')
  await expect(drawer.getByRole('alert')).toContainText('暫時無法讀取任務清單')
  await capture(page, info, 'drawer-error', '.task-drawer [role=alert]')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})
