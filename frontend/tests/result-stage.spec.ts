import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const studio = '/#/studio/checkpoint'
const canvas = (page: Page) => page.getByRole('region', { name: '創作畫布', exact: true })
const tiles = (page: Page) => page.getByRole('group', { name: '近期生成' }).getByRole('button')
const button = (page: Page, name: string) => canvas(page).getByRole('button', { name, exact: true })
const picture = (page: Page) => canvas(page).locator('.result-viewport img')
async function checkZoom(page: Page, factor = 1) {
  await expect
    .poll(() =>
      picture(page).evaluate((img: HTMLImageElement, factor) => {
        const area = img.parentElement!
        const scale =
          Math.min(area.clientWidth / img.naturalWidth, area.clientHeight / img.naturalHeight) *
          factor
        const label = area.closest('.result-canvas')!.querySelector('.actual-size')?.textContent
        return (
          Math.abs(img.getBoundingClientRect().width - img.naturalWidth * scale) < 1 &&
          Math.abs(img.getBoundingClientRect().height - img.naturalHeight * scale) < 1 &&
          label === Number((scale * 100).toFixed(1)) + '%'
        )
      }, factor),
    )
    .toBe(true)
}
async function createJobs(request: APIRequestContext, multi = false) {
  await request.post('/qa/engine/success')
  const response = await request.post('/qa/studio-results?multi=' + multi)
  expect(response.ok()).toBeTruthy()
  return (await response.json()) as { id: string; model: string; seed: string }[]
}
function originals(page: Page) {
  const paths: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/^\/api\/jobs\/[^/]+\/results\/\d+\/image$/.test(path)) paths.push(path)
  })
  return paths
}
test.afterEach(async ({ request }) => {
  await request.post('/qa/studio-results/reset')
  await request.post('/qa/engine/uncertain')
})
test('a single result has no adjacent image', async ({ page, request }) => {
  const { artwork_id } = await (await request.get('/qa/state')).json()
  const { job_id } = await (await request.get('/api/artworks/' + artwork_id)).json()
  await page.route('**/api/library/jobs?*', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.items = body.items.filter((job: { id: string }) => job.id === job_id)
    await route.fulfill({ response, json: body })
  })
  await page.goto(studio)
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 64)
  await checkZoom(page)
  await canvas(page).locator('.actual-size').click()
  await expect(picture(page)).toHaveCSS('width', '64px')
  await expect(tiles(page)).toHaveCount(1)
  await expect(button(page, '上一張')).toBeDisabled()
  await expect(button(page, '下一張')).toBeDisabled()
})
test('nine jobs keep their order, selection, draft and history without speculative imports or original reads', async ({
  page,
  request,
}) => {
  const jobs = await createJobs(request)
  const reads = originals(page)
  const before = await (await request.get('/api/artworks')).json()
  await page.goto(studio)
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 704)
  const recent = tiles(page)
  await expect(recent).toHaveCount(9)
  for (const [i, job] of jobs.entries())
    await expect(recent.nth(i)).toHaveAccessibleName('預覽任務 ' + job.id + ' · 第 1 張')
  expect(reads).toEqual(['/api/jobs/' + jobs[0]!.id + '/results/0/image'])
  await expect(button(page, '上一張')).toBeDisabled()
  await expect(button(page, '匯入並收藏')).toBeEnabled()
  await page.locator('#draft-prompt').fill('keep this draft')
  const seed = await page.locator('#seed').inputValue()
  await recent.nth(7).click()
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 648)
  await button(page, '下一張').click()
  await expect(button(page, '下一張')).toBeDisabled()
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 640)
  await button(page, '上一張').click()
  await expect(recent.nth(7)).toHaveAttribute('aria-pressed', 'true')
  await expect(canvas(page).locator('.stage-dimensions')).toHaveText('648 × 360')
  await button(page, '成圖資訊').click()
  const dialog = page.getByRole('dialog', { name: '成圖資訊' })
  for (const text of Object.values(jobs[7]!)) await expect(dialog).toContainText(text)
  await dialog.getByRole('button', { name: '關閉' }).click()
  await expect(page.locator('#draft-prompt')).toHaveValue('keep this draft')
  await expect(page.locator('#seed')).toHaveValue(seed)
  await page.getByRole('button', { name: '查看全部', exact: true }).click()
  await expect(page.locator('[id^="generation-task-"][id$="' + jobs[7]!.id + '"]')).toBeFocused()
  await page.getByRole('button', { name: '在畫布預覽任務 ' + jobs[3]!.id, exact: true }).click()
  await expect(recent.nth(3)).toHaveAttribute('aria-pressed', 'true')
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 680)
  await expect(page.getByRole('button', { name: '查看全部', exact: true })).toBeFocused()
  expect(await (await request.get('/api/artworks')).json()).toEqual(before)
})
test('saved thumbnails reopen offline, including a missing thumbnail fallback', async ({
  page,
  request,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const jobs = await createJobs(request)
  const saved: string[] = []
  for (const job of jobs) {
    const result = await (await request.post('/api/jobs/' + job.id + '/artworks?index=0')).json()
    saved.push(result.imported[0].id)
  }
  await request.post('/qa/engine/offline')
  const reads = originals(page)
  const thumb = (id: string) => '/api/artworks/' + id + '/image?thumbnail=true'
  await page.route('**' + thumb(saved[4]!), (route) => route.abort())
  await page.goto(studio)
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 704)
  const recent = tiles(page)
  for (const [i, id] of saved.entries()) {
    if (i === 4) await expect(recent.nth(i)).toContainText(jobs[i]!.id.slice(0, 8))
    else {
      const img = recent.nth(i).locator('img')
      await expect(img).toHaveAttribute('src', thumb(id))
      await expect
        .poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth))
        .toBeGreaterThan(0)
    }
  }
  await expect(recent.last()).toBeInViewport({ ratio: 1 })
  expect(reads).toEqual(['/api/jobs/' + jobs[0]!.id + '/results/0/image'])
  await page.screenshot({ path: info.outputPath('nine.png') })
  for (const [width, height] of [
    [1280, 800],
    [1920, 1080],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    const tile = await recent.first().boundingBox()
    expect(tile!.width).toBeGreaterThanOrEqual(84)
    expect(tile!.height).toBeGreaterThanOrEqual(70)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    await canvas(page).scrollIntoViewIfNeeded()
    await expect(button(page, '下一張')).toBeInViewport({ ratio: 1 })
    if (width === 390) {
      const photo = (await picture(page).boundingBox())!
      const next = (await button(page, '下一張').boundingBox())!
      const zoom = (await canvas(page).locator('.result-tools').boundingBox())!
      expect(next.y).toBeGreaterThanOrEqual(photo.y + photo.height)
      expect(next.x).toBeGreaterThanOrEqual(zoom.x + zoom.width)
    }
    await page.screenshot({ path: info.outputPath('nine-' + width + '.png') })
  }
  await recent.last().click()
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 640)
  await button(page, '上一張').click()
  await expect(recent.nth(7)).toHaveAttribute('aria-pressed', 'true')
  await expect(recent.nth(7)).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await recent.nth(4).click()
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 672)
  await expect(recent.nth(4)).toHaveAttribute('aria-pressed', 'true')
  const audit = await new AxeBuilder({ page })
    .include('.studio-preview')
    .include('.recent-results')
    .analyze()
  expect(audit.violations.map((v) => v.id)).toEqual([])
})
test('rapid switches, errors and fullscreen retain only the selected output and its original bytes', async ({
  page,
  request,
}) => {
  const jobs = await createJobs(request, true)
  const path = '/api/jobs/' + jobs[0]!.id + '/results/1/image'
  const expected = await (await request.get(path)).body()
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**' + path,
    async (route) => {
      await gate
      await route.fulfill({ body: expected, contentType: 'image/png' })
    },
    { times: 1 },
  )
  await page.goto(studio)
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 704)
  await button(page, '放大').click()
  await checkZoom(page, 1.25)
  await button(page, '符合畫布').click()
  await checkZoom(page)
  await button(page, '全螢幕').click()
  await expect(button(page, '退出全螢幕')).toBeVisible()
  await button(page, '放大').click()
  const stalled = page.waitForRequest('**' + path)
  await button(page, '下一張').click()
  await stalled
  await expect(canvas(page).getByRole('link', { name: '下載目前原圖' })).toHaveCount(0)
  await button(page, '下一張').click()
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 696)
  release()
  await checkZoom(page)
  await button(page, '退出全螢幕').click()
  await page.route(
    '**' + path,
    (route) => route.fulfill({ status: 502, json: { detail: '暫時離線' } }),
    { times: 1 },
  )
  await button(page, '上一張').click()
  await expect(canvas(page).getByRole('alert')).toContainText('暫時離線')
  await expect(picture(page)).toHaveCount(0)
  await expect(tiles(page).nth(1)).toHaveAttribute('aria-pressed', 'true')
  await button(page, '重新讀取結果').click()
  await expect(canvas(page).locator('.stage-dimensions')).toHaveText('360 × 640')
  const saving = page.waitForEvent('download')
  await canvas(page).getByRole('link', { name: '下載目前原圖' }).click()
  const download = await saving
  expect(download.suggestedFilename()).toBe(jobs[0]!.id + '-1.png')
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(chunk)
  expect(Buffer.concat(chunks)).toEqual(expected)
})
test('only the chosen output is imported and its favorite synchronizes with the exact library artwork', async ({
  page,
  request,
}) => {
  const [job] = await createJobs(request, true)
  const base = '/api/jobs/' + job!.id
  await page.goto(studio)
  await canvas(page).locator('.stage-result-meta select').selectOption('1')
  await expect(picture(page)).toHaveJSProperty('naturalHeight', 640)
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.url().includes(base + '/artworks')) posts.push(r.url())
  })
  await button(page, '保存這張').evaluate((el: HTMLButtonElement) => {
    el.click()
    el.click()
  })
  await expect(button(page, '開啟作品庫')).toBeVisible()
  expect(posts).toHaveLength(1)
  const results = async () => (await (await request.get(base + '/results')).json()).items
  const [first, second] = await results()
  expect(first.saved).toBe(false)
  expect(second.saved).toBe(true)
  const organization = '**/api/artworks/' + second.artwork_id + '/organization'
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    organization,
    async (route) => {
      const response = await route.fetch()
      await gate
      await route.fulfill({ response })
    },
    { times: 1 },
  )
  const sent = page.waitForRequest(organization)
  await button(page, '收藏作品').click()
  await sent
  const saved = page.waitForResponse(organization)
  try {
    await button(page, '上一張').click()
    await expect(picture(page)).toHaveJSProperty('naturalWidth', 704)
  } finally {
    release()
  }
  await saved
  await expect(button(page, '匯入並收藏')).toBeEnabled()
  await button(page, '下一張').click()
  await expect(button(page, '取消收藏')).toHaveAttribute('aria-pressed', 'true')
  expect((await results())[1].favorite).toBe(true)
  await button(page, '開啟作品庫').click()
  const dialog = page.locator('.artwork-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('#artwork-preview-title')).toHaveText(second.filename)
  await expect(dialog.locator('.artwork-favorite')).toHaveAttribute('aria-pressed', 'true')
  await dialog.locator('.artwork-favorite').click()
  await expect(dialog.locator('.artwork-favorite')).toHaveAttribute('aria-pressed', 'false')
  await dialog.getByRole('button', { name: '關閉', exact: true }).click()
  await page.goBack()
  await expect(button(page, '收藏作品')).toHaveAttribute('aria-pressed', 'false')
  await expect(picture(page)).toHaveJSProperty('naturalHeight', 640)
  await page.reload()
  await expect(tiles(page).nth(1).locator('img')).toHaveAttribute(
    'src',
    '/api/artworks/' + second.artwork_id + '/image?thumbnail=true',
  )
  await tiles(page).nth(1).click()
  await expect(button(page, '收藏作品')).toBeVisible()
  const current = (await results())[1]
  const concurrent = await request.patch('/api/artworks/' + current.artwork_id + '/organization', {
    data: { revision: current.revision, favorite: true },
  })
  expect(concurrent.ok()).toBeTruthy()
  await button(page, '收藏作品').click()
  await expect(canvas(page).getByRole('alert')).toBeVisible()
  await expect(button(page, '取消收藏')).toHaveAttribute('aria-pressed', 'true')
})

test('UX18 decoded pixels, fit, pan and keyboard navigation stay with the focused canvas', async ({
  page,
  request,
}, info) => {
  const [job] = await createJobs(request, true)
  await page.setViewportSize({ width: 1440, height: 900 })
  const large = await page.evaluate(() => {
    const sheet = document.createElement('canvas')
    sheet.width = 2048
    sheet.height = 1280
    const ctx = sheet.getContext('2d')!
    ctx.fillStyle = '#345878'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#e2c6a2'
    ctx.fillRect(32, 32, 400, 90)
    return sheet.toDataURL().split(',')[1]!
  })
  await page.route('**/api/jobs/' + job!.id + '/results/0/image', (route) =>
    route.fulfill({ body: Buffer.from(large, 'base64'), contentType: 'image/png' }),
  )
  await page.goto(studio)
  const area = canvas(page).locator('.result-viewport')
  const frame = canvas(page).locator('.result-canvas')
  const scale = frame.locator('.actual-size')
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 2048)
  await checkZoom(page)
  const initial = await scale.innerText()
  await page.setViewportSize({ width: 1280, height: 800 })
  await checkZoom(page)
  await expect(scale).not.toHaveText(initial)
  await page.screenshot({ path: info.outputPath('fit.png') })
  await scale.click()
  await expect(scale).toHaveText('100%')
  await expect(picture(page)).toHaveCSS('width', '2048px')
  await expect(picture(page)).toHaveCSS('height', '1280px')
  const box = (await area.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  const offset = () => area.evaluate((el) => [el.scrollLeft, el.scrollTop])
  const before = await offset()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 60, y - 35)
  await page.mouse.up()
  const after = await offset()
  expect(after).toEqual([before[0]! + 60, before[1]! + 35])
  await page.mouse.move(x, y)
  expect(await offset()).toEqual(after)
  await page.mouse.down()
  await area.dispatchEvent('pointercancel', { pointerId: 1 })
  await page.mouse.move(x - 30, y - 25)
  await page.mouse.up()
  expect(await offset()).toEqual(after)
  await picture(page).dblclick()
  await checkZoom(page)
  await picture(page).dblclick()
  await expect(scale).toHaveText('100%')
  await button(page, '符合畫布').click()
  await button(page, '全螢幕').click()
  await expect(button(page, '退出全螢幕')).toBeVisible()
  await checkZoom(page)
  await frame.press('ArrowLeft')
  await expect(tiles(page).first()).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 360)
  await checkZoom(page)
  await button(page, '退出全螢幕').click()
  await checkZoom(page)
  await page.locator('#draft-prompt').press('ArrowRight')
  await frame.dispatchEvent('keydown', { key: 'ArrowRight', isComposing: true })
  await frame.press('Control+ArrowRight')
  await button(page, '成圖資訊').click()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('dialog', { name: '成圖資訊' })).toContainText(job!.id + '-1.png')
  await page.keyboard.press('Escape')
  await expect(tiles(page).nth(1)).toHaveAttribute('aria-pressed', 'true')
  await frame.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 688)
  await tiles(page).last().click()
  await frame.press('ArrowRight')
  await expect(tiles(page).last()).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, '下一張')).toBeDisabled()
})

test('UX18 confirming a second output imports once and retries only the failed favorite', async ({
  page,
  request,
}, info) => {
  const [job] = await createJobs(request, true)
  const base = '/api/jobs/' + job!.id
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/artworks') && ['POST', 'PATCH'].includes(r.method()))
      writes.push(r.method() + ' ' + r.url().split('/api/')[1])
  })
  await page.goto(studio)
  // A second job can occupy the second slot until the first manifest arrives.
  await page
    .getByRole('button', { name: '預覽任務 ' + job!.id + ' · 第 2 張', exact: true })
    .click()
  await expect(picture(page)).toHaveJSProperty('naturalHeight', 640)
  const dialog = page.getByRole('dialog', { name: '匯入並收藏' })
  await button(page, '匯入並收藏').click()
  await expect(dialog).toContainText(job!.id + '-1.png')
  await dialog.screenshot({ path: info.outputPath('confirm.png') })
  await dialog.getByRole('button', { name: '取消' }).click()
  expect(writes).toEqual([])
  let resume!: () => void
  const gate = new Promise<void>((r) => (resume = r))
  await page.route('**' + base + '/artworks?index=1', async (route) => {
    const result = await route.fetch()
    await gate
    await route.fulfill({ response: result })
  })
  await page.route(
    '**/api/artworks/*/organization',
    (route) => route.fulfill({ status: 503, json: { detail: '暫時無法更新' } }),
    { times: 1 },
  )
  await button(page, '匯入並收藏').click()
  const sent = page.waitForRequest('**' + base + '/artworks?index=1')
  await dialog.getByRole('button', { name: '匯入並收藏' }).evaluate((el: HTMLButtonElement) => {
    el.click()
    el.click()
  })
  await sent
  try {
    await button(page, '上一張').click()
    await expect(picture(page)).toHaveJSProperty('naturalWidth', 704)
  } finally {
    resume()
  }
  await expect(button(page, '匯入並收藏')).toBeEnabled()
  await expect(canvas(page).getByRole('alert')).toHaveCount(0)
  await button(page, '下一張').click()
  await expect(canvas(page).getByRole('alert')).toContainText('已匯入作品庫，收藏未確認')
  await button(page, '收藏作品').click()
  await expect(button(page, '取消收藏')).toHaveAttribute('aria-pressed', 'true')
  await expect(canvas(page).getByRole('alert')).toHaveCount(0)
  const { items } = await (await request.get(base + '/results')).json()
  expect(items[0].saved).toBe(false)
  expect(items[1].favorite).toBe(true)
  const patch = 'PATCH artworks/' + items[1].artwork_id + '/organization'
  expect(writes).toEqual(['POST jobs/' + job!.id + '/artworks?index=1', patch, patch])
})

test('UX18 empty canvas routes to real recipes and assets without creating a job', async ({
  page,
  request,
}, info) => {
  const state = await (await request.get('/qa/state')).json()
  await page.route('**/api/library/jobs?*', (route) =>
    route.fulfill({ json: { items: [], next_cursor: null } }),
  )
  await page.goto(studio)
  await expect(canvas(page).locator('.actual-size')).toHaveCount(0)
  await expect(button(page, '選擇起始配方')).toBeVisible()
  await page.screenshot({ path: info.outputPath('empty.png') })
  await button(page, '選擇起始配方').click()
  await expect(page).toHaveURL(/#\/studio\/simple$/)
  await button(page, '前往參考素材').click()
  await expect(page).toHaveURL(/#\/assets$/)
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts)
})

test('UX18 viewing an older result shows the current status and opens its own history row', async ({
  page,
  request,
}, info) => {
  const [latest, older] = await createJobs(request)
  const status = page.locator('.recent-title .result-status')
  let phase = 'queued'
  await page.route('**/api/library/jobs?*', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    data.items[0] = {
      ...data.items[0],
      id: '00000000-0000-4000-8000-000000000001',
      status: phase,
      progress: { percent: 42, node: 'sample' },
    }
    await route.fulfill({ json: data })
  })
  await page.route('**/api/jobs/00000000-0000-4000-8000-000000000001/events*', (route) =>
    route.abort(),
  )
  for (const [state, label] of [
    ['queued', '等待生成'],
    ['failed', '失敗'],
    ['unknown', '結果待確認'],
    ['running', '生成中 42%'],
  ] as const) {
    phase = state
    if (state === 'queued') await page.goto(studio)
    else await page.reload()
    await expect(status).toContainText(label)
    await expect(status).toContainText('預覽 ' + older!.id.slice(0, 8))
    await expect(picture(page)).toHaveJSProperty('naturalWidth', 696)
  }
  await page.screenshot({ path: info.outputPath('progress.png') })
  await page.getByRole('button', { name: '查看全部', exact: true }).click()
  await expect(page.locator('[id^="generation-task-"][id$="' + older!.id + '"]')).toBeFocused()
  await expect(page.getByLabel('舞台任務')).toBeVisible()
  await page.getByLabel('舞台任務').selectOption('00000000-0000-4000-8000-000000000001')
  await expect(canvas(page)).toContainText('生成中')
  await expect(canvas(page)).toContainText('42%')
  await page.evaluate(
    (id) => localStorage.setItem('atelier-pending-submission', JSON.stringify({ request_id: id })),
    latest!.id,
  )
  await page.reload()
  await expect(status).toContainText('提交待確認')
  await expect(page.getByRole('button', { name: '恢復原提交請求' })).toBeEnabled()
})

test('UX18 missing saved originals show recovery advice without stale actions', async ({
  page,
  request,
}) => {
  const [job] = await createJobs(request)
  const base = '**/api/jobs/' + job!.id + '/results'
  await page.route(base, async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    Object.assign(data.items[0], { saved: true, local_available: false, artwork_id: 'missing' })
    await route.fulfill({ json: data })
  })
  await page.route(base + '/0/image', (route) =>
    route.fulfill({ status: 502, json: { detail: '原引擎離線' } }),
  )
  await page.goto(studio)
  await expect(canvas(page).getByRole('alert')).toHaveText(/原引擎離線/)
  await expect(canvas(page).locator('.stage-caption')).toContainText(
    '作品庫原圖遺失，無法讀取引擎結果',
  )
  await expect(canvas(page).locator('.actual-size')).toHaveCount(0)
  await expect(canvas(page).locator('.canvas-actions')).toHaveCount(0)
  await canvas(page).locator('.result-canvas').press('ArrowRight')
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 696)
  await expect(canvas(page).getByRole('alert')).toHaveCount(0)
})

test('UX23 redraw opens the complete job separately from saving one image', async ({
  page,
  request,
}) => {
  const [job] = await createJobs(request, true)
  await page.goto(studio)
  await page.getByRole('combobox', { name: '創作工作流程' }).selectOption('image')
  await expect(button(page, '保存這張')).toBeVisible()
  await button(page, '管理整批').click()
  await expect(page.locator('#artwork-job')).toHaveValue(job!.id)
  const { items } = await (await request.get('/api/jobs/' + job!.id + '/results')).json()
  expect(items.map((item: { saved: boolean }) => item.saved)).toEqual([false, false])
})
