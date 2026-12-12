import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const studio = '/#/studio/checkpoint'
const canvas = (page: Page) => page.getByRole('region', { name: '創作畫布', exact: true })
const tiles = (page: Page) => page.getByRole('group', { name: '近期生成' }).getByRole('button')
const button = (page: Page, name: string) => canvas(page).getByRole('button', { name, exact: true })
const picture = (page: Page) => canvas(page).locator('.result-viewport img')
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
  await expect(button(page, '請先匯入作品庫再收藏')).toBeDisabled()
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
  await expect(canvas(page).getByText('125%')).toBeVisible()
  await button(page, '符合畫布').click()
  await expect(canvas(page).getByText('100%')).toBeVisible()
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
  await expect(canvas(page).getByText('100%')).toBeVisible()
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
  await button(page, '匯入作品庫').evaluate((el: HTMLButtonElement) => {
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
  await expect(button(page, '請先匯入作品庫再收藏')).toBeDisabled()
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
