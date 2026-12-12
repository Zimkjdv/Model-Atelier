import { test, expect, type Page, type APIRequestContext } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'

const read = async (file: string) => JSON.parse(await readFile('../models/' + file, 'utf8'))
const extras = (await read('simple-creation-extra-templates-v1.json')).templates
const styles = (await read('simple-style-templates-v1.json')).templates
const animagine = await read('animagine-xl-4.0-opt.json')
const pony = await read('pony-v6-xl.json')
let original: Record<string, string>

async function register(request: APIRequestContext, manifest = animagine) {
  expect(
    (
      await request.put('/api/models/metadata', {
        data: {
          engine_url: original.engine_url,
          name: 'demo.safetensors',
          architecture: 'sdxl',
          sha256: manifest.sha256,
        },
      })
    ).ok(),
  ).toBeTruthy()
}
test.beforeEach(async ({ request }) => {
  const catalog = await (await request.get('/api/models')).json()
  original = {
    ...catalog.models.find((v: { name: string }) => v.name === 'demo.safetensors'),
    engine_url: catalog.engine_url,
  }
  await request.post('/qa/engine/success')
  await request.post('/qa/simple-creation')
  await request.post('/qa/flux-extensions')
  await request.post('/qa/simple-style')
  await request.post('/api/engine/capabilities/sync')
  await register(request)
})
test.afterEach(async ({ request }) => {
  await request.put('/api/models/metadata', {
    data: {
      engine_url: original.engine_url,
      name: 'demo.safetensors',
      architecture: original.architecture,
      sha256: original.sha256,
      version: original.version,
    },
  })
  await request.post('/qa/simple-style?enabled=false')
  await request.post('/qa/simple-creation?enabled=false')
  await request.post('/qa/flux-extensions?enabled=false')
  await request.post('/qa/engine/uncertain')
  await request.post('/api/engine/capabilities/sync')
})
async function generate(page: Page, path = '/api/generate') {
  const response = page.waitForResponse(
    (r) => r.url().endsWith(path) && r.request().method() === 'POST',
  )
  await page.getByRole('button', { name: '生成圖片', exact: true }).click()
  const result = await response
  expect(result.ok(), await result.text()).toBeTruthy()
  await expect(page.getByRole('button', { name: '存入作品庫', exact: true })).toBeVisible()
  return { job: await result.json(), body: result.request().postDataJSON() }
}

for (const [model, label, path] of [
  ['animagine', '日系人物插畫', '/api/generate'],
  ['pony', '動漫場景', '/api/generate'],
  ['flux', 'FLUX 插畫實驗', '/api/flux/generate'],
])
  test(`${model}: five recipes, exact extra prompts/seeds, explicit generation and source transfer`, async ({
    page,
    request,
  }) => {
    if (model === 'pony') await register(request, pony)
    const before = (await (await request.get('/qa/state')).json()).prompts
    await page.goto('/#/studio/simple')
    const models = page.getByRole('group', { name: '起始配方', exact: true })
    await expect(models.getByRole('button')).toHaveCount(4)
    await models.getByRole('button').filter({ hasText: label }).click()
    const choices = page.getByRole('group', { name: '模型內的起始配方' })
    await expect(choices.getByRole('button')).toHaveCount(5)
    for (const recipe of extras.filter((r: { model_id: string }) => r.model_id === model)) {
      if (await page.locator('.recipe-toggle').isVisible())
        await page.getByRole('button', { name: '切換配方' }).click()
      await choices.getByRole('button').filter({ hasText: recipe.title }).click()
      await page.getByRole('button', { name: '載入起始配方', exact: true }).click()
      await expect(page.locator('#simple-prompt')).toHaveValue(recipe.prompt)
      await page.locator('.simple-recipe > summary').first().click()
      await expect(page.locator('.simple-recipe pre')).toContainText(
        '"seed": "' + recipe.seed + '"',
      )
      await page.locator('.simple-recipe > summary').first().click()
      await page.locator('.simple-example > summary').click()
      const downloaded = page.waitForEvent('download')
      await page.getByRole('link', { name: '下載完整配方與實測紀錄（JSON）' }).click()
      const download = await downloaded
      expect(download.suggestedFilename()).toContain(recipe.id)
      await page.locator('.simple-example > summary').click()
    }
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
    const last = extras.filter((r: { model_id: string }) => r.model_id === model).at(-1)
    const { job, body } = await generate(page, path)
    expect(body.seed).toBe(last.seed)
    expect(body.prompt).toBe(last.prompt)
    expect(body.template_selection).toEqual({ template_id: last.id, template_version: 1 })
    expect(job.template_context.modified).toBe(false)
    await page.getByRole('button', { name: '存入作品庫', exact: true }).click()
    await expect(page.getByRole('button', { name: '已存入作品庫', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
    await expect(page.locator(model === 'flux' ? '#flux-prompt' : '#draft-prompt')).toHaveValue(
      last.prompt,
    )
  })

for (const width of [1440, 390])
  for (const task of ['lora', 'reference'])
    test(`${width}px ${task}: simple task, source, save, edit and advanced transfer`, async ({
      page,
      request,
    }, info) => {
      await page.setViewportSize({ width, height: 1000 })
      const recipe = styles.find((r: { task: string }) => r.task === task)
      const before = (await (await request.get('/qa/state')).json()).prompts
      await page.goto('/#/studio/simple')
      await page
        .getByRole('group', { name: '畫風控制任務' })
        .getByRole('button')
        .filter({ hasText: recipe.title })
        .click()
      await page.getByRole('button', { name: '載入起始配方', exact: true }).click()
      await expect(page.locator('#simple-prompt')).toHaveValue(recipe.prompt)
      if (task === 'reference') {
        await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeDisabled()
        await page.getByRole('button', { name: '使用自產示範參考圖', exact: true }).click()
        await expect(page.locator('#simple-reference')).not.toHaveJSProperty('value', '')
        await expect(page.locator('#simple-reference .asset-input-thumb')).toBeVisible()
        const enlarge = page.getByRole('button', { name: '放大參考圖片' })
        await enlarge.click()
        await expect(
          page.getByRole('dialog', { name: '參考圖片原圖' }).locator('img'),
        ).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(enlarge).toBeFocused()
        await page.locator('#simple-reference-weight').fill('0.4')
        await expect(page.getByRole('status').filter({ hasText: '已修改配方' })).toBeVisible()
        await page.locator('#simple-reference-weight').fill('0.6')
      }
      expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
      if (width === 1440) {
        await page.locator('.simple-editor h3').scrollIntoViewIfNeeded()
        await page.screenshot({
          path: info.outputPath('simple-' + task + '-ready.png'),
          fullPage: false,
        })
      }
      const path = task === 'reference' ? '/api/reference/generate' : '/api/generate'
      const first = await generate(page, path)
      expect(first.job.template_context.modified).toBe(false)
      expect(first.job.template_context.selection.template_id).toBe(recipe.id)
      if (task === 'lora')
        expect(first.body.loras).toEqual([
          {
            name: 'pixel_art_lora_sdxl_comfy_v1.safetensors',
            enabled: true,
            strength_model: 1,
            strength_clip: 1,
          },
        ])
      else {
        expect(first.body.reference_ids).toEqual([first.body.image_asset_id])
        expect(first.body.reference_weight).toBe(0.6)
        expect(first.body.loras).toEqual([])
        expect(first.job.reference_metadata[0].id).toBe(first.body.image_asset_id)
      }
      await page.getByRole('button', { name: '存入作品庫', exact: true }).click()
      await expect(page.getByRole('button', { name: '已存入作品庫', exact: true })).toBeDisabled()
      await page.getByRole('button', { name: '編輯描述', exact: true }).click()
      await page.locator('#simple-prompt').fill(recipe.prompt + ', green coat')
      const edited = await generate(page, path)
      expect(edited.job.template_context.changed_fields).toContain('prompt')
      expect(edited.body.seed).toBe(first.body.seed)
      expect(
        (await (await request.get('/api/jobs/' + first.job.id)).json()).template_context.modified,
      ).toBe(false)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      expect(
        (
          await new AxeBuilder({ page })
            .include('.atelier-shell')
            .withTags(['wcag2a', 'wcag2aa'])
            .analyze()
        ).violations,
      ).toEqual([])
      await page.screenshot({ path: info.outputPath('simple-' + task + '.png'), fullPage: true })
      await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
      await expect(
        page.locator(task === 'reference' ? '#reference-prompt' : '#draft-prompt'),
      ).toHaveValue(edited.body.prompt)
      if (task === 'reference') {
        await expect(page.locator('#reference-source')).toHaveJSProperty(
          'value',
          first.body.image_asset_id,
        )
        const response = page.waitForResponse(
          (r) => r.url().endsWith(path) && r.request().method() === 'POST',
        )
        await page.getByRole('button', { name: '生成圖片', exact: true }).click()
        const advanced = await response
        expect(advanced.ok(), await advanced.text()).toBeTruthy()
        expect((await advanced.json()).template_context.selection.template_id).toBe(recipe.id)
      }
    })

test('missing style dependencies are explicit and repair opens their model category', async ({
  page,
  request,
}) => {
  const loras = await (await request.get('/api/loras')).json()
  const reference = await (await request.get('/api/reference-components')).json()
  await page.route('**/api/loras', (route) => route.fulfill({ json: { ...loras, loras: [] } }))
  await page.route('**/api/reference-components', (route) =>
    route.fulfill({ json: { ...reference, components: [] } }),
  )
  await page.goto('/#/studio/simple')
  for (const [task, filename, tab] of [
    ['lora', 'pixel_art_lora_sdxl_comfy_v1.safetensors', 'LoRA'],
    ['reference', 'ip-adapter-plus_sdxl_vit-h.safetensors', '元件'],
  ]) {
    const recipe = styles.find((r: { task: string }) => r.task === task)
    await page
      .getByRole('group', { name: '畫風控制任務' })
      .getByRole('button')
      .filter({ hasText: recipe.title })
      .click()
    await expect(page.locator('.simple-repair')).toContainText(filename)
    await expect(page.getByRole('button', { name: '載入起始配方', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: '前往對應模型分類', exact: true }).first().click()
    await expect(page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await page
      .getByRole('navigation')
      .getByRole('button', { name: '創作工作台', exact: true })
      .click()
    await expect(page.locator('.simple-editor h3')).toHaveText(recipe.title)
  }
})

test('reference upload, uncertain response and advanced recovery retain the original UUID and template', async ({
  page,
  request,
}) => {
  const before = (await (await request.get('/qa/state')).json()).prompts
  await page.goto('/#/studio/simple')
  await page
    .getByRole('group', { name: '畫風控制任務' })
    .getByRole('button')
    .filter({ hasText: '參考一張圖片的畫風' })
    .click()
  await page.getByRole('button', { name: '載入起始配方', exact: true }).click()
  await page
    .locator('#simple-reference-upload')
    .setInputFiles('../docs/guide/images/examples/reference-source.png')
  await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeEnabled()
  const asset = await page
    .locator('#simple-reference')
    .evaluate((el) => (el as HTMLButtonElement).value)
  await page.route('**/api/reference/generate', async (route) => {
    await route.fetch()
    await route.abort('failed')
  })
  await page.getByRole('button', { name: '生成圖片', exact: true }).click()
  const recover = page.getByRole('button', { name: '恢復原提交請求', exact: true })
  await expect(recover).toBeEnabled()
  const key = 'atelier-pending-reference-submission'
  const frozen = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key))!)
  expect(frozen.template_selection).toEqual({ template_id: 'style-reference', template_version: 1 })
  expect(frozen.image_asset_id).toBe(asset)
  await page.unroute('**/api/reference/generate')
  await page.goto('/#/studio/reference')
  await expect(recover).toBeEnabled()
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/api/reference/generate') && r.request().method() === 'POST',
  )
  await recover.click()
  const recovered = await response
  expect(recovered.ok()).toBeTruthy()
  const job = await recovered.json()
  expect(job.id).toBe(frozen.request_id)
  expect(job.template_context.selection).toEqual(frozen.template_selection)
  expect(job.template_context.modified).toBe(false)
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before + 1)
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull()
})

test('reference transfer cancellation preserves both forms and source image', async ({ page }) => {
  await page.goto('/#/studio/reference')
  await page.locator('#reference-prompt').fill('keep existing advanced reference description')
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await page
    .getByRole('group', { name: '畫風控制任務' })
    .getByRole('button')
    .filter({ hasText: '參考一張圖片的畫風' })
    .click()
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  await page.getByRole('button', { name: '使用自產示範參考圖', exact: true }).click()
  await expect(page.locator('#simple-reference')).not.toHaveJSProperty('value', '')
  const asset = await page
    .locator('#simple-reference')
    .evaluate((el) => (el as HTMLButtonElement).value)
  await page.locator('#simple-prompt').fill('keep simple reference description')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
  await expect(page.locator('#reference-prompt')).toHaveValue(
    'keep existing advanced reference description',
  )
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await expect(page.locator('#simple-prompt')).toHaveValue('keep simple reference description')
  await expect(page.locator('#simple-reference')).toHaveJSProperty('value', asset)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
  await expect(page.locator('#reference-prompt')).toHaveValue('keep simple reference description')
  await expect(page.locator('#reference-source')).toHaveJSProperty('value', asset)
})

test('UX16 reference picker keeps the original across pages, cancellation, stale searches and invalid revisions', async ({
  page,
  request,
}, info) => {
  const before = await (await request.get('/qa/state')).json()
  const data = await (await request.get('/api/assets/' + before.asset_id + '/image')).body()
  const records: { id: string; title: string; revision: number; purpose: string }[] = []
  try {
    for (let i = 0; i < 41; i++) {
      const response = await request.post('/api/assets?filename=UX16-' + i + '.png', {
        data,
        headers: { 'Content-Type': 'image/png' },
      })
      expect(response.ok()).toBeTruthy()
      records.push(await response.json())
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/#/studio/simple')
    await page
      .getByRole('group', { name: '畫風控制任務' })
      .getByRole('button')
      .filter({ hasText: '參考一張圖片的畫風' })
      .click()
    await page.getByRole('button', { name: '套用後修改', exact: true }).click()
    await page.getByRole('button', { name: '使用自產示範參考圖' }).click()
    const input = page.locator('#simple-reference')
    await expect(input).not.toHaveJSProperty('value', '')
    const original = await input.getAttribute('value')
    const dialog = page.getByRole('dialog', { name: '選擇參考圖片' })
    const search = dialog.getByLabel('搜尋素材')
    const items = dialog.locator('.asset-options button')
    await input.press('Enter')
    await expect(search).toBeFocused()
    await search.fill('UX16-')
    await expect(dialog.getByRole('status')).toHaveText('共 41 張')
    await expect(items).toHaveCount(40)
    await dialog.getByRole('button', { name: '下一頁' }).click()
    await expect(items).toHaveCount(1)
    await items.first().click()
    await dialog.getByRole('button', { name: '上一頁' }).click()
    await expect(items).toHaveCount(40)
    await expect(input).toHaveJSProperty('value', original)
    const thumbnail = await items.first().locator('img').boundingBox()
    const title = await items.first().locator('span').boundingBox()
    const next = await items.nth(2).boundingBox()
    expect(thumbnail!.y + thumbnail!.height).toBeLessThanOrEqual(title!.y)
    expect(title!.y + title!.height).toBeLessThanOrEqual(next!.y)
    await page.screenshot({ path: info.outputPath('asset-picker.png') })
    await dialog.getByRole('button', { name: '清除選取' }).click()
    await expect(dialog.getByRole('button', { name: '確認清除' })).toBeVisible()
    await expect(input).toHaveJSProperty('value', original)
    await page.keyboard.press('Escape')
    await expect(input).toBeFocused()
    await expect(input).toHaveJSProperty('value', original)
    await input.click()
    let release = () => {}
    const paused = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/library/assets?*', async (route) => {
      if (new URL(route.request().url()).searchParams.get('q') === 'obsolete') await paused
      await route.continue()
    })
    const delayed = page.waitForRequest((r) => r.url().includes('q=obsolete'))
    await search.fill('obsolete')
    await delayed
    const target = records[10]
    await search.fill(target.title)
    await dialog.getByLabel('素材用途').selectOption(target.purpose)
    await expect(items).toHaveCount(1)
    release()
    await expect(items.first()).toContainText(target.title)
    const confirm = dialog.getByRole('button', { name: '確認選取' })
    const real = await (await request.get('/api/assets/' + target.id)).json()
    for (const [change, message] of [
      [{ revision: real.revision + 1 }, '已變更'],
      [{ archived: true }, '已封存'],
      [{ image_available: false }, '圖片無法讀取'],
    ] as const) {
      await items.first().click()
      await page.route(
        '**/api/assets/' + target.id,
        (r) => r.fulfill({ json: { ...real, ...change } }),
        { times: 1 },
      )
      await confirm.click()
      await expect(dialog.getByRole('alert')).toContainText(message)
      await expect(input).toHaveJSProperty('value', original)
    }
    await items.first().click()
    await confirm.click()
    await expect(input).toBeFocused()
    await expect(input).toHaveJSProperty('value', target.id)
    await expect(input).toContainText(target.title)
    await expect(input.locator('img')).toBeVisible()
    await input.click()
    await dialog.getByRole('button', { name: '管理／上傳素材' }).click()
    await expect(page).toHaveURL(/#\/assets$/)
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts)
  } finally {
    for (const { id, title, revision, purpose } of records)
      await request.put('/api/assets/' + id, { data: { title, revision, purpose, archived: true } })
  }
})

test('UX16 cancelling a recipe transfer keeps the active redraw workflow and both prompts', async ({
  page,
  request,
}) => {
  const before = await (await request.get('/qa/state')).json()
  await page.goto('/#/studio/checkpoint')
  const menu = page.getByRole('combobox', { name: '創作工作流程' })
  await menu.selectOption('image')
  await page.locator('#draft-prompt').fill('my redraw')
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  await page.locator('#simple-prompt').fill('new recipe')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
  await expect(menu).toHaveValue('image')
  await expect(page.locator('#draft-prompt')).toHaveValue('my redraw')
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await expect(page.locator('#simple-prompt')).toHaveValue('new recipe')
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts)
})
