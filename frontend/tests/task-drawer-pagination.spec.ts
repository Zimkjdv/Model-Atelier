import { chooseCheckpoint } from './checkpoint-studio'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const countPath = '/api/library/jobs/active-count'
const overviewPath = '/api/library/jobs/overview'

async function setVisibility(page: Page, state: DocumentVisibilityState) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
}

async function trackProgressStreams(page: Page) {
  await page.addInitScript(() => {
    const streams = new Map<EventTarget, string>()
    const stats = { ids: [] as string[], peak: 0 }
    Object.assign(window, { taskStreams: stats })
    // Track the lifecycle without opening sockets to either synthetic engine.
    window.EventSource = class extends EventTarget {
      constructor(url: string) {
        super()
        streams.set(this, url.split('/')[3])
        stats.ids = [...streams.values()]
        stats.peak = Math.max(stats.peak, streams.size)
      }

      close() {
        streams.delete(this)
        stats.ids = [...streams.values()]
      }
    } as unknown as typeof EventSource
  })

  return () =>
    page.evaluate(
      () => (window as Window & { taskStreams: { ids: string[]; peak: number } }).taskStreams,
    )
}

test.afterEach(async ({ page, request }) => {
  await page.close()
  expect((await request.post('/qa/task-drawer-jobs/reset')).ok()).toBeTruthy()
})

test('unfinished job pages reach the oldest original job with bounded read-only browsing', async ({
  page,
  request,
}) => {
  const fixture = await request.post('/qa/task-drawer-jobs')
  expect(fixture.ok()).toBeTruthy()
  const { active_ids: ids, other_engine: otherEngine } = (await fixture.json()) as {
    active_ids: string[]
    other_engine: string
  }
  const writes: string[] = []
  page.on('request', (value) => {
    if (value.url().includes('/api/') && value.method() !== 'GET') writes.push(value.url())
  })
  const streamStats = await trackProgressStreams(page)
  const before = (await (await request.get('/qa/state')).json()).prompts
  const oldest = ids[0]
  const overview = '**/api/library/jobs/overview?active_page=*'
  let failNextPage = true
  await page.route(overview, (route) => {
    if (failNextPage && new URL(route.request().url()).searchParams.get('active_page') === '2') {
      failNextPage = false
      return route.fulfill({ status: 503, json: { detail: '暫時無法讀取任務清單。' } })
    }
    return route.continue()
  })
  await page.goto('/#/system')
  const trigger = page.getByRole('button', { name: /任務抽屜/ })
  await trigger.click()
  const drawer = page.getByRole('dialog', { name: '生成任務' })
  const nav = drawer.getByRole('navigation', { name: '未完成任務分頁' })
  const active = drawer.getByRole('list', { name: '未完成任務' }).getByRole('listitem')
  const firstPage = [...ids].reverse().slice(0, 20)
  const secondPage = ids.slice(0, 5).reverse()
  const listedIds = () =>
    active.evaluateAll((entries) => entries.map((entry) => entry.getAttribute('data-task-id')))
  await expect(drawer.getByText('25 個未完成', { exact: true })).toBeVisible()
  await expect(nav.getByRole('status')).toHaveText('未完成任務第 1／2 頁')
  await expect.poll(listedIds).toEqual(firstPage)
  await expect(
    drawer.getByRole('list', { name: '最近結束的任務' }).getByRole('listitem'),
  ).toHaveCount(10)
  await expect.poll(async () => (await streamStats()).ids).toEqual(firstPage.slice(0, 4))

  await nav.getByRole('button', { name: '下一頁' }).click()
  await expect(drawer.getByRole('alert')).toContainText('暫時無法讀取任務清單')
  await expect(nav.getByRole('status')).toHaveText('未完成任務第 1／2 頁')
  await expect.poll(listedIds).toEqual(firstPage)
  const last = nav.getByRole('button', { name: '最早一頁' })
  await last.focus()
  await page.keyboard.press('Enter')
  await expect(nav.getByRole('status')).toHaveText('未完成任務第 2／2 頁')
  await expect(last).toBeFocused()
  await expect(last).toBeDisabled()
  await expect(drawer.getByRole('alert')).toHaveCount(0)
  await expect(drawer.getByText('25 個未完成', { exact: true })).toBeVisible()
  await expect(drawer.getByRole('list', { name: '最近結束的任務' })).toHaveCount(0)
  await expect.poll(listedIds).toEqual(secondPage)
  await expect.poll(async () => (await streamStats()).ids).toEqual(secondPage.slice(0, 4))
  expect((await streamStats()).peak).toBe(4)

  await drawer.getByRole('button', { name: '更新任務清單' }).click()
  await expect(nav.getByRole('status')).toHaveText('未完成任務第 2／2 頁')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect.poll(async () => (await streamStats()).ids).toEqual([])
  const reloaded = page.waitForResponse('**/api/library/jobs/overview?active_page=2')
  await trigger.click()
  expect((await reloaded).ok()).toBeTruthy()
  await expect.poll(listedIds).toEqual(secondPage)
  await nav.getByRole('button', { name: '上一頁' }).click()
  await expect.poll(listedIds).toEqual(firstPage)
  await nav.getByRole('button', { name: '下一頁' }).click()
  await expect.poll(listedIds).toEqual(secondPage)

  expect((await request.post('/qa/task-drawer-jobs/finish-five')).ok()).toBeTruthy()
  await drawer.getByRole('button', { name: '更新任務清單' }).click()
  await expect(drawer.getByText('20 個未完成', { exact: true })).toBeVisible()
  await expect(nav).toBeHidden()
  await expect.poll(listedIds).toEqual([...ids.slice(0, 20)].reverse())

  const oldJob = drawer.locator(`[data-task-id="${oldest}"]`)
  await expect(oldJob).toContainText('結果待確認')
  await expect(oldJob).toContainText(otherEngine)
  const detail = page.waitForResponse((value) => value.url().endsWith('/api/jobs/' + oldest))
  await oldJob.getByRole('button', { name: '前往原任務' }).click()
  await expect(drawer).toBeHidden()
  await expect(page).toHaveURL(/#\/studio\/checkpoint$/)
  await expect(page.locator('.job').filter({ hasText: oldest })).toBeFocused()
  expect((await detail).ok()).toBeTruthy()
  expect((await streamStats()).peak).toBe(4)
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
  expect(writes).toEqual([])
})

test('the closed drawer polls only for its count and reopening replaces a pending count', async ({
  page,
  request,
}) => {
  const { active_total: initial } = (await (await request.get(countPath)).json()) as {
    active_total: number
  }
  const streamStats = await trackProgressStreams(page)
  const reads: string[] = []
  page.on('request', (value) => {
    const path = new URL(value.url()).pathname
    if (path === countPath || path === overviewPath) reads.push(path)
  })
  let delayNextCount = false
  let releaseCount!: () => void
  const delayed = new Promise<void>((resolve) => (releaseCount = resolve))
  await page.route('**' + countPath, async (route) => {
    if (!delayNextCount) return route.continue()
    delayNextCount = false
    await delayed
    await route.fulfill({ json: { active_total: 999 } }).catch(() => {})
  })
  await page.clock.install()
  await page.goto('/#/system')
  const trigger = page.getByRole('button', { name: /任務抽屜/ })
  const badge = trigger.locator('.task-count')
  const drawer = page.getByRole('dialog', { name: '生成任務' })
  await expect(badge).toHaveText(String(initial))

  expect((await request.post('/qa/task-drawer-jobs')).ok()).toBeTruthy()
  await page.clock.fastForward(15000)
  await expect(badge).toHaveText(String(initial + 25))
  expect((await request.post('/qa/task-drawer-jobs/finish-five')).ok()).toBeTruthy()
  await page.clock.fastForward(15000)
  await expect(badge).toHaveText(String(initial + 20))
  expect(reads).toEqual([countPath, countPath, countPath])
  expect((await streamStats()).ids).toEqual([])

  await setVisibility(page, 'hidden')
  await page.clock.fastForward(45000)
  expect(reads).toHaveLength(3)
  const resumed = page.waitForResponse('**' + countPath)
  await setVisibility(page, 'visible')
  expect((await resumed).ok()).toBeTruthy()

  delayNextCount = true
  const pendingCount = page.waitForRequest('**' + countPath)
  try {
    await page.clock.fastForward(15000)
    await pendingCount
    await trigger.click()
    await expect(drawer.getByText(`${initial + 20} 個未完成`, { exact: true })).toBeVisible()
    await expect.poll(async () => (await streamStats()).ids.length).toBe(4)
    expect(reads.slice(-2)).toEqual([countPath, overviewPath])
  } finally {
    releaseCount()
  }

  await setVisibility(page, 'hidden')
  await expect.poll(async () => (await streamStats()).ids).toEqual([])
  const readsBefore = reads.length
  await page.clock.fastForward(45000)
  expect(reads).toHaveLength(readsBefore)
  const reopened = page.waitForResponse('**/api/library/jobs/overview?active_page=1')
  await setVisibility(page, 'visible')
  expect((await reopened).ok()).toBeTruthy()
  await expect.poll(async () => (await streamStats()).ids.length).toBe(4)
  const collapsed = page.waitForResponse('**' + countPath)
  await drawer.getByRole('button', { name: '關閉', exact: true }).click()
  expect((await collapsed).ok()).toBeTruthy()
  await expect(badge).toHaveText(String(initial + 20))
  expect(await streamStats()).toEqual({ ids: [], peak: 4 })
  expect(reads.slice(-2)).toEqual([overviewPath, countPath])
})

test('drawer styles keep the same tasks and only confirmed controls write to the original job', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const streams = await trackProgressStreams(page)
  const [queued, running, unknown] = ['queued', 'running', 'unknown'].map((status, index) => ({
    status,
    id: '12345678-9000-4000-8000-00000000000' + index,
    revision: 1,
    created_at: '2026-12-12T12:00:00Z',
    engine_url: 'http://original.invalid:8188',
    checkpoint: 'demo.safetensors',
    error: status === 'unknown' ? '待引擎確認提交' : null,
    progress:
      status === 'running'
        ? { node: 'Sampler', percent: 35, updated_at: '2026-12-12T12:01:00Z' }
        : null,
  }))
  const tasks = [queued, running, unknown]
  const writes: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/') && req.method() !== 'GET')
      writes.push(new URL(req.url()).pathname)
  })
  await page.route('**' + overviewPath + '?*', (route) =>
    route.fulfill({
      json: {
        items: tasks,
        active_page: 1,
        active_limit: 20,
        active_total: tasks.filter((item) => !['cancelled', 'stopped'].includes(item.status))
          .length,
      },
    }),
  )
  for (const [index, action] of ['cancel', 'stop'].entries()) {
    const task = tasks[index]
    await page.route('**/api/jobs/' + task.id + '/' + action, (route) => {
      task.status = index === 0 ? 'cancelled' : 'stopped'
      task.revision++
      return route.fulfill({ json: task })
    })
  }
  await page.goto('/#/system')
  await page.getByRole('button', { name: /任務抽屜/ }).click()
  const drawer = page.getByRole('dialog', { name: '生成任務' })
  const entries = tasks.map((task) => drawer.locator('[data-task-id="' + task.id + '"]'))
  const [waiting, active, uncertain] = entries
  await expect(waiting).toContainText('已排隊')
  await expect(active.getByRole('progressbar')).toHaveAttribute('value', '35')
  await expect(uncertain.getByText(/避免重複送出/)).toBeVisible()
  await expect(uncertain.getByRole('button')).toHaveCount(1)
  await expect(uncertain.locator('.job-endpoint')).toBeHidden()
  await uncertain.locator('summary').click()
  await expect(uncertain.getByText(unknown.id, { exact: false })).toBeVisible()
  await expect(uncertain.getByText('待引擎確認提交')).toBeVisible()
  await waiting.getByRole('button', { name: '取消排隊' }).click()
  await active.getByRole('button', { name: '停止此任務' }).click()
  await drawer.getByRole('button', { name: '完整模式' }).click()
  for (const entry of entries) await expect(entry.locator('.job-endpoint')).toBeVisible()
  await expect(waiting.getByRole('button', { name: '確認取消此任務' })).toBeVisible()
  await expect(active.getByRole('button', { name: '確認停止此任務' })).toBeVisible()
  await drawer.getByRole('button', { name: '簡潔模式' }).click()
  await expect(uncertain.locator('.job-endpoint')).toBeHidden()
  await expect(active.getByRole('progressbar')).toHaveAttribute('value', '35')
  expect(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect((await streams()).ids).toEqual(tasks.map((t) => t.id))
  await waiting.getByRole('button', { name: '保留任務' }).click()
  await active.getByRole('button', { name: '繼續生成' }).click()
  expect(writes).toEqual([])
  await waiting.getByRole('button', { name: '取消排隊' }).click()
  await waiting.getByRole('button', { name: '確認取消此任務' }).click()
  await expect(waiting).toContainText('已取消排隊')
  await active.getByRole('button', { name: '停止此任務' }).click()
  await active.getByRole('button', { name: '確認停止此任務' }).click()
  await expect(active).toContainText('已停止生成')
  await expect(drawer.getByText('1 個未完成', { exact: true })).toBeVisible()
  expect(writes).toEqual([
    '/api/jobs/' + queued.id + '/cancel',
    '/api/jobs/' + running.id + '/stop',
  ])
})

test('drawer opens the selected import, uses local thumbnails and tolerates missing files', async ({
  page,
  request,
}) => {
  await request.post('/qa/engine/success')
  const [job] = await (await request.post('/qa/studio-results?registered=true&multi=true')).json()
  try {
    const images: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('/results/') && req.url().endsWith('/image')) images.push(req.url())
    })
    await page.goto('/#/system')
    const trigger = page.getByRole('button', { name: /任務抽屜/ })
    const drawer = page.getByRole('dialog', { name: '生成任務' })
    const entry = drawer.locator('[data-task-id="' + job.id + '"]')
    const manifest = page.waitForResponse('**/api/jobs/' + job.id + '/results')
    await trigger.click()
    expect((await manifest).ok()).toBeTruthy()
    await expect(entry.getByText('無縮圖')).toBeVisible()
    await entry.getByRole('button', { name: '到作品庫匯入' }).click()
    await expect(page.locator('#artwork-job')).toHaveValue(job.id)
    const imported = page.waitForResponse('**/api/jobs/' + job.id + '/artworks')
    await page.getByRole('button', { name: '匯入／補齊圖片' }).click()
    expect((await imported).ok()).toBeTruthy()
    await trigger.click()
    const image = entry.getByRole('img', { name: '生成結果縮圖' })
    await expect(image).toHaveAttribute('src', /\/api\/artworks\/.+\/image\?thumbnail=true/)
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
    await drawer.getByRole('button', { name: '完整模式' }).click()
    await expect(image).toBeVisible()
    await page.keyboard.press('Escape')
    await page.route('**/api/artworks/*/image?thumbnail=true', (route) =>
      route.fulfill({ status: 404 }),
    )
    const missing = page.waitForResponse(
      (r) => r.status() === 404 && r.url().includes('thumbnail=true'),
    )
    await trigger.click()
    await missing
    await expect(entry.getByText('無縮圖')).toBeVisible()
    await expect(entry.getByRole('button', { name: '前往原任務' })).toBeEnabled()
    await page.unroute('**/api/artworks/*/image?thumbnail=true')
    await drawer.getByRole('button', { name: '更新任務清單' }).click()
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
    expect(images).toEqual([])
  } finally {
    await request.post('/qa/studio-results/reset')
    await request.post('/qa/engine/uncertain')
  }
})

test('failed task details survive style changes and restore settings without resubmission', async ({
  page,
  request,
}) => {
  await request.post('/qa/engine/failed')
  try {
    const source = await page.context().newPage()
    await source.goto('/#/studio/checkpoint')
    await chooseCheckpoint(source, 'demo.safetensors')
    await source.locator('#draft-prompt').fill('A mountain at dusk')
    const submitted = source.waitForResponse('**/api/generate')
    await source.getByRole('button', { name: '生成圖片', exact: true }).click()
    const job = await (await submitted).json()
    await source.close({ runBeforeUnload: false })
    const failed = await (await request.post('/api/jobs/' + job.id + '/refresh')).json()
    expect(failed.status).toBe('failed')
    const before = (await (await request.get('/qa/state')).json()).prompts
    await page.goto('/#/system')
    await page.getByRole('button', { name: /任務抽屜/ }).click()
    const drawer = page.getByRole('dialog', { name: '生成任務' })
    const entry = drawer.locator('[data-task-id="' + job.id + '"]')
    await expect(entry.getByText(/可前往原任務載入原設定/)).toBeVisible()
    await drawer.getByRole('button', { name: '完整模式' }).click()
    await expect(entry.getByText(failed.error, { exact: true })).toBeVisible()
    await expect(entry.locator('details')).toContainText(failed.failure_info.message)
    await drawer.getByRole('button', { name: '簡潔模式' }).click()
    await entry.getByRole('button', { name: '前往原任務' }).click()
    await page.getByRole('button', { name: '載入原設定並調整：' + job.id }).click()
    await expect(page.locator('#draft-prompt')).toHaveValue('A mountain at dusk')
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
  } finally {
    await request.post('/qa/engine/uncertain')
  }
})

test('starting generation invalidates queue confirmation and keeps the drawer accessible', async ({
  page,
}, info) => {
  await trackProgressStreams(page)
  const job = {
    id: '50288f6c-1c7b-4ae0-9ba4-6d1c4ddc03ca',
    status: 'queued',
    revision: 1,
    checkpoint: 'demo.safetensors',
    engine_url: 'http://original.invalid:8188',
    created_at: '2026-12-12T12:00:00Z',
  }
  const posts: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/') && req.method() === 'POST') posts.push(req.url())
  })
  await page.route('**' + overviewPath + '?*', (route) =>
    route.fulfill({ json: { items: [job], active_total: 1, active_limit: 20, active_page: 1 } }),
  )
  await page.goto('/#/system')
  await page.getByRole('button', { name: /任務抽屜/ }).click()
  const drawer = page.getByRole('dialog', { name: '生成任務' })
  await drawer.getByRole('button', { name: '取消排隊' }).press('Enter')
  await expect(drawer.getByRole('button', { name: '確認取消此任務' })).toBeVisible()
  await expect(drawer.getByRole('button', { name: '保留任務' })).toBeFocused()
  job.status = 'running'
  job.revision++
  await drawer.getByRole('button', { name: '更新任務清單' }).click()
  await expect(drawer.getByRole('button', { name: '停止此任務', exact: true })).toBeVisible()
  await expect(drawer.getByRole('button', { name: /確認取消此任務|確認停止此任務/ })).toHaveCount(0)
  await drawer.getByRole('button', { name: '完整模式' }).click()
  await drawer.getByRole('button', { name: '停止此任務' }).press('Enter')
  await expect(drawer.getByRole('button', { name: '確認停止此任務' })).toBeVisible()
  await expect(drawer.getByRole('button', { name: '繼續生成' })).toBeFocused()
  const results = await new AxeBuilder({ page })
    .include('.task-drawer')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  await drawer.screenshot({ path: info.outputPath('drawer-confirm.png') })
  expect(results.violations).toEqual([])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /任務抽屜/ }).click()
  await expect(drawer.getByRole('button', { name: '停止此任務', exact: true })).toBeVisible()
  expect(posts).toEqual([])
})
