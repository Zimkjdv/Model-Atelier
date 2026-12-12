import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { chooseCheckpoint, chooseSourceImage } from './checkpoint-studio'
import { capture, previewMedia, recent, sizes, styles, settle } from './desktop-capture'

const scenes = [
  'repaint',
  'inpaint',
  'control',
  'style',
  'character',
  'flux',
  'pvc',
  'vae',
  'krea2',
  'recipe',
  'pixel',
  'single',
] as const
type Scene = (typeof scenes)[number]
const top = (page: Page) => page.locator('.app-topbar')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const prompt =
  'A young woman with windswept hair overlooking a seaside town at sunset, glowing clouds, distant mountains, cinematic lighting, detailed anime illustration'
const sourceFields: Partial<Record<Scene, string>> = {
  repaint: 'image-asset',
  inpaint: 'inpaint-source',
  control: 'control-source',
  style: 'reference-source',
  character: 'reference-source',
  vae: 'flux-extension-image',
  single: 'simple-reference',
}

async function garden(request: APIRequestContext) {
  const data = (await previewMedia()).animagine
  const uploaded = await request.post('/api/assets?filename=garden.webp', {
    data: Buffer.from(data.split(',')[1], 'base64'),
    headers: { 'Content-Type': data.slice(5, data.indexOf(';')) },
  })
  expect(uploaded.ok(), await uploaded.text()).toBeTruthy()
  const item = await uploaded.json()
  const saved = await request.put('/api/assets/' + item.id, {
    data: { title: '夏日花園', purpose: 'style', archived: false, revision: item.revision },
  })
  expect(saved.ok(), await saved.text()).toBeTruthy()
  return (await saved.json()).id as string
}

// Substitute media only for the nine synthetic history jobs. The journey
// keeps live listings so newly generated outputs and imports use the real APIs.
async function reel(
  page: Page,
  request: APIRequestContext,
  jobs: { id: string }[],
  visualOnly = true,
) {
  const data = await previewMedia()
  const keys = new Map(jobs.map(({ id }, i) => [id, recent[i]]))
  const listing = await (await request.get('/api/library/jobs?limit=40&workflow=checkpoint')).json()
  const items = jobs.map(({ id }) => listing.items.find((item: { id: string }) => item.id === id))
  expect(items.every(Boolean)).toBeTruthy()
  if (visualOnly)
    await page.route('**/api/library/jobs?*', (route) =>
      route.fulfill({ json: { ...listing, items, total: items.length, next_cursor: null } }),
    )
  await page.route('**/api/jobs/*/results', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[3]
    if (!keys.has(id) || jobs[0].id === id) return route.continue()
    const response = await route.fetch()
    const json = await response.json()
    Object.assign(json.items[0], { artwork_id: id, saved: true, thumbnail_available: true })
    await route.fulfill({ response, json })
  })
  await page.route(/\/api\/(artworks|jobs)\/[^/]+\/(results\/0\/)?image(\?|$)/, (route) => {
    const key = keys.get(new URL(route.request().url()).pathname.split('/')[3])
    return key
      ? route.fulfill({
          contentType: 'image/webp',
          body: Buffer.from(data[key].split(',')[1], 'base64'),
        })
      : route.continue()
  })
}

async function prepare(page: Page, scene: Scene, source: string) {
  const simple = ['recipe', 'pixel', 'single'].includes(scene)
  const flux = ['flux', 'pvc', 'vae'].includes(scene)
  const family = simple
    ? 'simple'
    : flux
      ? 'flux'
      : scene === 'repaint'
        ? 'checkpoint'
        : ['style', 'character'].includes(scene)
          ? 'reference'
          : scene
  await page.goto('/#/studio/' + family)
  await top(page).getByRole('button', { name: styles[0] }).click()
  const menu = page.getByRole('combobox', { name: '創作工作流程' })
  if (simple) {
    await expect(page.locator('.result-viewport img:visible')).toBeVisible()
    if (scene !== 'recipe')
      await page
        .getByRole('group', { name: '畫風控制任務' })
        .getByRole('button')
        .nth(scene === 'pixel' ? 0 : 1)
        .click()
    await button(page, '載入起始配方').click()
    await expect(page.locator('#simple-prompt')).not.toHaveValue('')
  } else {
    if (scene === 'repaint') await menu.selectOption('image')
    if (scene === 'pvc') await button(page, 'FLUX LoRA／圖生圖').click()
    if (scene === 'vae') await menu.selectOption('image')
    if (!flux && scene !== 'krea2') await chooseCheckpoint(page, 'demo.safetensors')
    if (family === 'reference') await page.locator('#reference-mode').selectOption(scene)
    const prefix =
      scene === 'repaint'
        ? 'draft'
        : scene === 'krea2'
          ? 'krea'
          : flux && scene !== 'flux'
            ? 'flux-extension'
            : family
    await page.locator('#' + prefix + '-prompt').fill(prompt)
  }
  const field = sourceFields[scene]
  if (field) await chooseSourceImage(page, '#' + field, source)
  if (scene === 'inpaint') {
    const editor = page.getByRole('region', { name: '遮罩繪製', exact: true })
    if (!(await editor.getByRole('button', { name: '中央區塊' }).isVisible()))
      await editor.locator('summary').click()
    await editor.getByRole('button', { name: '中央區塊', exact: true }).click()
    await editor.getByRole('button', { name: '保存遮罩', exact: true }).click()
    await expect(page.locator('#inpaint-mask')).not.toHaveValue('')
  }
  if (scene === 'repaint') await page.locator('#repaint-percent').fill('60')
  if (['control', 'inpaint'].includes(scene)) await button(page, '生成結果').click()
  await expect(page.locator('.result-viewport img:visible').first()).toBeVisible()
}

for (const scene of scenes)
  test('UX20 desktop ' + scene, async ({ page, request }, info) => {
    test.setTimeout(100000)
    page.setDefaultTimeout(6500)
    await page.setViewportSize({ width: 1440, height: 900 })
    const state = await (await request.get('/qa/state')).json()
    const writes: string[] = []
    page.on('request', (r) => {
      if (r.method() !== 'GET' && /\/api\/(.*generate|training\/)/.test(r.url()))
        writes.push(r.url())
    })
    const rows = []
    const catalog = await (await request.get('/api/models')).json()
    const { architecture, sha256, version } = catalog.models.find(
      (m: { name: string }) => m.name === 'demo.safetensors',
    )
    const model = { engine_url: catalog.engine_url, name: 'demo.safetensors' }
    const simple = ['recipe', 'pixel', 'single'].includes(scene)
    try {
      for (const path of [
        '/qa/engine/success',
        '/qa/simple-creation',
        // Install the fixture's full sampler catalog before registering the pixel LoRA.
        ...(simple || ['flux', 'pvc', 'vae'].includes(scene) ? ['/qa/flux-extensions'] : []),
        '/qa/simple-style',
        ...(scene === 'krea2' ? ['/qa/krea2'] : []),
        '/api/engine/capabilities/sync',
      ])
        expect((await request.post(path)).ok(), path).toBeTruthy()
      if (simple) {
        const manifest = JSON.parse(await readFile('../models/animagine-xl-4.0-opt.json', 'utf8'))
        expect(
          (
            await request.put('/api/models/metadata', {
              data: { ...model, architecture: 'sdxl', sha256: manifest.sha256 },
            })
          ).ok(),
        ).toBeTruthy()
      }
      const source = sourceFields[scene] ? await garden(request) : ''
      const jobs = await (await request.post('/qa/studio-results?registered=true')).json()
      await reel(page, request, jobs)
      await prepare(page, scene, source)
      if (simple) await expect(button(page, '生成圖片')).toBeEnabled()
      for (const [index, style] of styles.entries()) {
        await top(page).getByRole('button', { name: style }).click()
        for (const theme of ['dark', 'light']) {
          if ((await page.locator('html').getAttribute('data-theme')) !== theme)
            await top(page)
              .getByRole('button', { name: /切換至[深淺]色/ })
              .click()
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
          await expect(page.locator('html')).toHaveAttribute(
            'data-ui',
            index ? 'advanced' : 'essential',
          )
          for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height })
            await page.evaluate(() => {
              for (const el of document.querySelectorAll(
                '.studio-fields-scroll,.recipe-fields,.simple-editor,.krea-settings,.studio-settings',
              ))
                el.scrollTop = 0
            })
            const name = [scene, width, index ? 'advanced' : 'essential', theme].join('-')
            const row = await capture(page, info, name, '.result-viewport img:visible')
            if (!index && simple) {
              // UX24: measure the actual image and controls, including scroll clipping.
              expect.soft(row.width, name).toBeGreaterThanOrEqual(width * 0.55)
              const inputs =
                scene === 'single'
                  ? ['simple-reference', 'simple-reference-weight', 'simple-prompt']
                  : ['simple-prompt']
              for (const id of inputs) {
                const exposed = await page.locator('#' + id).evaluate((el) => {
                  const box = el.getBoundingClientRect()
                  return [box.top + 3, box.bottom - 3].every((y) =>
                    el.contains(document.elementFromPoint(box.x + box.width / 2, y)),
                  )
                })
                expect.soft(exposed, name + ' ' + id).toBe(true)
              }
            }
            const field = sourceFields[scene]
            if (field)
              expect
                .soft(
                  await page.locator('#' + field).evaluate((el) => (el as HTMLInputElement).value),
                  name,
                )
                .toBe(source)
            rows.push(row)
          }
        }
      }
      if (simple) {
        await top(page).getByRole('button', { name: styles[0] }).click()
        const current = await page.locator('#simple-prompt').inputValue()
        await expect(button(page, '下一張')).toBeEnabled()
        await button(page, '切換配方').click()
        await expect(page.locator('.simple-cards')).toBeVisible()
        await button(page, '收合配方').click()
        await button(page, '展開近期生成').click()
        await expect(page.locator('.recent-results button')).toHaveCount(9)
        await button(page, '收合近期生成').click()
        await expect(page.locator('.recent-results')).toBeHidden()
        await expect(page.locator('#simple-prompt')).toHaveValue(current)
      }
      expect(rows).toHaveLength(12)
      expect(writes).toEqual([])
      expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts)
    } finally {
      await writeFile(info.outputPath(scene + '.json'), JSON.stringify(rows, null, 2))
      if (simple)
        await request.put('/api/models/metadata', {
          data: { ...model, architecture, sha256, version },
        })
      for (const path of [
        '/qa/studio-results/reset',
        '/qa/flux-extensions?enabled=false',
        '/qa/simple-style?enabled=false',
        '/qa/simple-creation?enabled=false',
        '/qa/krea2?enabled=false',
        '/qa/engine/uncertain',
        '/api/engine/capabilities/sync',
      ])
        await request.post(path)
    }
  })

// Both static prototypes expose the same in-memory renderer. Set only initial
// inputs, using the prototype's own recipes, controls and artwork data.
for (const version of ['v2', 'v3'])
  test('UX20 prototype ' + version, async ({ page }, info) => {
    test.setTimeout(90000)
    await page.setViewportSize({ width: 1440, height: 900 })
    const file = version === 'v2' ? 'atelier-preview.html' : 'atelier-preview-v3.html'
    const url = new URL('../../docs/ui-redesign/' + file, import.meta.url).href
    const pages = [
      'studio',
      'gallery',
      'experiments',
      'assets',
      'models',
      'training',
      'system',
      'settings',
    ]
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    for (const name of [...pages, ...scenes]) {
      await page.goto(url)
      const index = pages.indexOf(name)
      if (index >= 0) await page.locator('nav button').nth(index).click()
      else if (['recipe', 'pixel', 'single'].includes(name)) {
        const id = name === 'recipe' ? 0 : name === 'pixel' ? 16 : 17
        await page.evaluate(
          `simple=true;templateId=${id};basic=recipeData(templateId);loaded=true;simpleRef=templateId===17?2:null;render(true)`,
        )
      } else {
        const model = ['flux', 'pvc', 'vae'].includes(name) ? 2 : name === 'krea2' ? 3 : 0
        const mode = ['repaint', 'vae'].includes(name)
          ? 1
          : name === 'inpaint'
            ? 2
            : name === 'control'
              ? 3
              : ['style', 'character'].includes(name)
                ? 4
                : 0
        await page.evaluate(
          `simple=false;setModel(${model});mode=${mode};form.spec={kind:${Number(name === 'character')},extension:${Number(name === 'pvc')}};reference=2;referenceStrength=60;render(true)`,
        )
      }
      await settle(page)
      if (index <= 0) {
        await expect(page.locator('.picture img').first()).toBeVisible()
        expect(await page.evaluate('artworks[current].title')).toBe('海風與暮色')
        if (name === 'repaint')
          expect(await page.evaluate('[artworks[reference].title,referenceStrength]')).toEqual([
            '夏日花園',
            60,
          ])
      }
      await page.screenshot({
        path: info.outputPath(version + '-' + name + '.jpg'),
        quality: 88,
        animations: 'disabled',
      })
    }
    expect(errors).toEqual([])
  })

const maxSeed = '18446744073709551615'
test('UX20 garden to sunset through two submissions, comparison and restore', async ({
  page,
  request,
}, info) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const state = await (await request.get('/qa/state')).json()
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/(.*generate|training\/)/.test(r.url()))
      posts.push(new URL(r.url()).pathname)
  })
  await request.post('/qa/engine/success')
  try {
    const source = await garden(request)
    const jobs = await (await request.post('/qa/studio-results?registered=true')).json()
    await reel(page, request, jobs, false)
    await prepare(page, 'repaint', source)
    const input = page.locator('#image-asset')
    const recent = page.getByRole('group', { name: '近期生成' }).getByRole('button')
    await expect(recent).toHaveCount(9)
    await expect(page.locator('.result-viewport img:visible')).toHaveJSProperty(
      'naturalWidth',
      1672,
    )
    await expect(recent.first()).toHaveAttribute('aria-pressed', 'true')
    await expect(input).toContainText('夏日花園')
    await expect(page.locator('.studio-advanced[open]')).toHaveCount(0)
    const sourceScroll = () =>
      input.evaluate((el) => el.closest('.studio-fields-scroll')!.scrollTop)
    await input.focus()
    const scroll = await sourceScroll()
    await input.press('Enter')
    const picker = page.getByRole('dialog', { name: '選擇參考圖片' })
    await picker.locator('button[value="' + state.asset_id + '"]').click()
    await picker.getByRole('button', { name: '取消' }).click()
    await expect(input).toBeFocused()
    expect(await sourceScroll()).toBe(scroll)
    await expect(input).toHaveJSProperty('value', source)
    await chooseSourceImage(page, '#image-asset', state.asset_id)
    await expect(input).toHaveJSProperty('value', state.asset_id)
    await chooseSourceImage(page, '#image-asset', source)
    await page.getByRole('slider', { name: '重繪強度滑桿' }).fill('65')
    await expect(page.locator('#repaint-percent')).toHaveValue('65')
    const resize = page.getByRole('button', { name: /圖片重繪設定/ })
    await resize.click()
    const dialog = page.getByRole('dialog', { name: '圖片重繪設定' })
    await dialog.getByLabel('輸入圖片縮放').selectOption('stretch')
    await dialog.getByRole('button', { name: '取消' }).click()
    await expect(resize).toBeFocused()
    await expect(page.locator('#image-resize')).toHaveValue('fit')
    const output = page.locator('.result-viewport img:visible')
    const previous = await output.getAttribute('src')
    await recent.nth(1).click()
    await expect(recent.nth(1)).toHaveAttribute('aria-pressed', 'true')
    await expect(output).toBeVisible()
    await expect(output).not.toHaveAttribute('src', previous!)
    const zoom = page.locator('.actual-size:visible')
    const before = await zoom.innerText()
    await button(page, '放大').click()
    await expect(zoom).not.toHaveText(before)
    await button(page, '符合畫布').click()
    await expect(zoom).toHaveText(before)
    await expect(input).toHaveJSProperty('value', source)
    await expect(page.locator('#draft-prompt')).toHaveValue(prompt)
    await expect(page.locator('.studio-advanced[open]')).toHaveCount(0)
    await page.locator('.quick-seed:visible input').fill(maxSeed)
    const copies: { request_id: string; settings: Record<string, unknown>; artwork?: string }[] = []
    for (const style of styles) {
      await top(page).getByRole('button', { name: style }).click()
      await expect(page.locator('#image-asset')).toHaveJSProperty('value', source)
      await expect(page.locator('#image-denoise')).toHaveValue('0.65')
      await expect(button(page, '生成圖片')).toBeInViewport()
      expect(posts).toHaveLength(copies.length)
      const sent = page.waitForResponse('**/api/generate')
      if (!copies.length) await page.locator('#draft-prompt').press('Control+Enter')
      else await button(page, '生成圖片').click()
      const response = await sent
      expect(response.ok(), await response.text()).toBeTruthy()
      const { request_id, ...settings } = response.request().postDataJSON()
      expect(settings).toMatchObject({
        prompt,
        image_asset_id: source,
        denoise: 0.65,
        seed: maxSeed,
        reference_resize: 'fit',
      })
      expect((await response.json()).id).toBe(request_id)
      expect((await request.post('/api/jobs/' + request_id + '/refresh')).ok()).toBeTruthy()
      copies.push({ request_id, settings })
      await expect(button(page, '生成圖片')).toBeEnabled()
    }
    expect(copies[0].settings).toEqual(copies[1].settings)
    expect(copies[0].request_id).not.toBe(copies[1].request_id)
    await page.locator('#draft-prompt').fill('unsaved')
    await page
      .getByRole('navigation', { name: '主要導覽' })
      .getByRole('button', { name: '作品庫' })
      .click()
    await button(page, '匯入任務結果').click()
    for (const copy of copies) {
      await page.locator('#artwork-job').selectOption(copy.request_id)
      const response = page.waitForResponse('**/api/jobs/' + copy.request_id + '/artworks')
      await button(page, '匯入／補齊圖片').click()
      const item = (await (await response).json()).imported[0]
      expect(item.job_id).toBe(copy.request_id)
      copy.artwork = item.id
      await page
        .locator('.artwork-card')
        .filter({ has: page.locator('img[src*="' + item.id + '"]') })
        .locator('.gallery-overlay.select')
        .click()
    }
    await button(page, '並排比較（2–4 張）').click()
    for (const copy of copies)
      await expect(page.locator('.comparison img[src*="' + copy.artwork + '"]')).toBeVisible()
    await page.goBack()
    await page
      .locator('.artwork-card')
      .filter({ has: page.locator('img[src*="' + copies[0].artwork + '"]') })
      .locator('.quick-restore')
      .click()
    await button(page, '確認載入').click()
    await expect(page.locator('#draft-prompt')).toHaveValue('unsaved')
    await button(page, '捨棄變更並載入').click()
    await expect(page.locator('#draft-prompt')).toHaveValue(prompt)
    await expect(page.locator('#image-asset')).toHaveJSProperty('value', source)
    await expect(page.locator('#seed')).toHaveValue(maxSeed)
    expect(posts).toEqual(['/api/generate', '/api/generate'])
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts + 2)
    await writeFile(info.outputPath('garden.json'), JSON.stringify(copies, null, 2))
  } finally {
    await request.post('/qa/studio-results/reset')
    await request.post('/qa/engine/uncertain')
  }
})

test('UX20 inpaint keeps source and mask in both explicit submissions', async ({
  page,
  request,
}, info) => {
  const state = await (await request.get('/qa/state')).json()
  await request.post('/qa/engine/success')
  const copies = []
  try {
    await page.goto('/#/studio/inpaint')
    await chooseCheckpoint(page, 'demo.safetensors')
    await chooseSourceImage(page, '#inpaint-source', state.asset_id)
    await page.locator('#inpaint-mask').selectOption(state.mask_asset_id)
    await page.locator('#inpaint-prompt').fill('Clouds over the sea')
    await page.locator('.quick-seed:visible input').fill(maxSeed)
    for (const style of styles) {
      await top(page).getByRole('button', { name: style }).click()
      await expect(button(page, '生成圖片')).toBeEnabled()
      const pending = page.waitForResponse('**/api/inpaint-feather/generate')
      await button(page, '生成圖片').click()
      const response = await pending
      expect(response.ok(), await response.text()).toBeTruthy()
      const { request_id, ...settings } = response.request().postDataJSON()
      expect(settings).toMatchObject({
        image_asset_id: state.asset_id,
        mask_asset_id: state.mask_asset_id,
        seed: maxSeed,
      })
      copies.push({ request_id, settings })
      await request.post('/api/jobs/' + request_id + '/refresh')
    }
    expect(copies[0].settings).toEqual(copies[1].settings)
    expect(copies[0].request_id).not.toBe(copies[1].request_id)
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts + 2)
    await writeFile(info.outputPath('inpaint-requests.json'), JSON.stringify(copies, null, 2))
  } finally {
    await request.post('/qa/engine/uncertain')
  }
})
