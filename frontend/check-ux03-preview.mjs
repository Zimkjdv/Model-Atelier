// Standalone file:// acceptance check. No Vite, backend fixture or running engine required.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const preview = new URL('../docs/ui-redesign/atelier-preview-v3.html', import.meta.url)
const captures = new URL('../runtime/quality/ux03/review/', import.meta.url)
const sizes = [
  [1280, 800],
  [1440, 900],
  [1920, 1080],
]
const scenes = [
  'studio',
  'gallery',
  'compare',
  'assets',
  'models',
  'training',
  'system',
  'settings',
]
const browser = await chromium.launch({ channel: process.env.ATELIER_BROWSER_CHANNEL || undefined })
try {
  const context = await browser.newContext({ offline: true })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  context.on('request', (request) => {
    if (!/^(file|data|blob|about):/.test(request.url())) errors.push(request.url())
  })
  const open = async (scene = '') => {
    // Changing only the fragment would keep the previous demonstration's state.
    await page.goto('about:blank')
    await page.goto(preview.href + (scene ? '#' + scene : ''))
    await page.locator('main > *').first().waitFor()
  }
  const action = (name, scope = page) => scope.locator(`[data-do="${name}"]:visible`).first()
  const click = (name) => action(name).click()
  const dialog = page.locator('dialog[open]')
  const inside = (name) => action(name, dialog).click()

  let views = 0
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    for (const scene of [...scenes, 'tasks', 'simple', 'asset']) {
      await open(scene)
      const inDialog = ['asset', 'tasks'].includes(scene)
      const toggle = inDialog ? inside : click
      const surface = inDialog ? dialog : page.locator('main')
      const initial = await surface.locator(':scope > *').first().elementHandle()
      const workspace = scene === 'asset' ? 3 : Math.max(0, scenes.indexOf(scene))
      for (const [change, style, theme] of [
        [null, 'essential', 'dark'],
        ['density:1', 'advanced', 'dark'],
        ['theme', 'advanced', 'light'],
        ['density:0', 'essential', 'light'],
      ]) {
        if (change) await toggle(change)
        const label = [scene, width, style, theme].join('-')
        assert.ok(await initial.evaluate((el) => el.isConnected), label)
        const state = await page.evaluate(() => {
          const root = document.documentElement
          const regions = document.querySelectorAll(
            'header, nav, main, .page, .config, .fields, .dialog-body, .dialog-head, .card, .box, .toolbar, .technical-row, .canvas-head, .asset-modes',
          )
          return [
            Number(document.body.dataset.workspace),
            root.dataset.ui,
            root.classList.contains('light') ? 'light' : 'dark',
            [...regions]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.className || el.tagName),
            [...document.images].filter((img) => img.complete && !img.naturalWidth).length,
          ]
        })
        assert.deepEqual(state, [workspace, style, theme, [], 0], label)
        assert.equal(
          (await surface.locator('.advanced-only:visible').count()) > 0,
          style === 'advanced',
          label,
        )
        if (scene === 'studio') {
          assert.equal(await page.locator('.film .thumb').count(), 9, label)
          for (const item of [
            action('generate'),
            page.locator('.picture img'),
            page.locator('.film'),
          ]) {
            const rect = await item.boundingBox()
            assert.ok(rect && rect.y > 0 && rect.y + rect.height <= height + 1, label)
          }
        }
        if (scene === 'models') {
          const boxes = await page
            .locator('.catalog-grid .card-face')
            .evaluateAll((items) => items.map((el) => el.getBoundingClientRect().toJSON()))
          assert.equal(boxes.length, 2, label)
          assert.ok(boxes[0].top === boxes[1].top && boxes[0].right < boxes[1].left, label)
        }
        if (scene === 'asset') {
          const visible = await dialog
            .locator('.asset-modes button')
            .evaluateAll(
              (buttons) =>
                buttons.filter(
                  (b) =>
                    b.getBoundingClientRect().bottom <=
                    b.closest('.dialog-body').getBoundingClientRect().bottom,
                ).length,
            )
          assert.equal(visible, 6, label)
        }
        if (width === 1440 && process.argv.includes('--screenshots')) {
          await page.screenshot({ path: fileURLToPath(new URL(label + '.png', captures)) })
        }
        views++
      }
    }
    console.log(`${width} × ${height} OK`)
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await open()
  await click('guide')
  await inside('coverage')
  assert.equal(await dialog.locator('.feature-map tbody tr').count(), 11)
  await inside('scenario:0')
  await click('models')
  assert.equal(await dialog.locator('[data-do^="model:"] img').count(), 4)
  await inside('model:1')
  const seed = '18446744073709551615'
  await page.fill('#seed', seed)
  await page.fill('#prompt', 'UX03 test')
  await click('show:1')
  await click('next')
  assert.ok(await action('detail:4').isVisible())
  await click('prev')
  await click('density:1')
  assert.ok(await action('detail:1').isVisible())
  assert.equal(await page.inputValue('#seed'), seed)
  assert.equal(await page.inputValue('#prompt'), 'UX03 test')
  assert.match(await action('models').innerText(), /Pony/)
  await click('sampling')
  assert.ok(await page.locator('dialog.drawer.sampling').isVisible())
  await page.fill('#steps', '26')
  await inside('density:0')
  await inside('theme')
  await page.keyboard.press('Control+Enter')
  assert.equal(await page.inputValue('#steps'), '26')
  assert.equal(await page.evaluate('loading'), false)
  await inside('sampleSave')
  await click('show:0')
  await click('favorite:0')
  assert.equal(await page.evaluate('library.has(0)'), false)
  await inside('collect:0')
  assert.ok(await page.evaluate('library.has(0) && favorites.has(0)'))
  await page.keyboard.press('Control+Enter')
  assert.equal(await page.evaluate('loading'), true)
  await click('density:1')
  await click('tasks')
  await inside('theme')
  await page.waitForFunction(() => !loading)
  assert.deepEqual(
    await page.evaluate('[recent.length, artworks[current].seed, artworks[current].steps]'),
    [10, seed, 26],
  )
  assert.ok(await dialog.isVisible())

  await open('models')
  await click('coverPick:1')
  await inside('coverNone:1')
  assert.equal(await page.locator('.card-face .cover-alt').count(), 1)
  await click('coverPick:1')
  await inside('coverSet:1:1')
  await click('prefer:1')
  await click('starredOnly')
  await click('density:1')
  assert.equal(await page.locator('.catalog-grid article').count(), 1)
  await click('applyModel:1')
  assert.match(await action('models').innerText(), /Pony/)
  assert.ok(
    await action('models')
      .locator('img')
      .evaluate((img) => img.src === images[artworks[1].key]),
  )
  await click('go:4')
  await click('prefer:1')
  assert.equal(await page.locator('.catalog-grid article').count(), 0)

  for (const style of ['essential', 'advanced']) {
    for (const [index, mode] of [1, 2, 3, 4, 4, 1].entries()) {
      await open('asset/' + style + '/light')
      if (index === 0) {
        await page.fill('#assetName', '未儲存')
        await inside('theme')
        await inside('assetMode:8:0')
        assert.equal(await page.inputValue('#assetName'), '未儲存')
        await page.fill('#assetName', '森林旅人')
      }
      await inside('assetMode:8:' + index)
      assert.deepEqual(
        await page.evaluate('[page, reference, mode, form.spec.kind, form.model, loading]'),
        [0, 8, mode, Number(index === 4), index === 5 ? 2 : 0, false],
      )
      assert.match(await action('source').innerText(), /森林旅人/)
    }
  }

  await open('settings/advanced/light')
  await page.locator('main [data-do="density:0"]').click()
  assert.equal(await action('density:0').getAttribute('aria-pressed'), 'true')
  await click('layout:1')
  await click('go:1')
  assert.ok(await page.locator('.grid.list').isVisible())
  await click('layout:2')
  assert.ok(await page.locator('.gallery-wall').isVisible())
  await click('go:4')
  assert.ok(await page.locator('.model-grid').isVisible())
  await click('go:1')
  await click('layout:0')
  await click('detail:1')
  await inside('lightbox:1:1')
  assert.ok(await action('lightbox:2:0', dialog).isVisible())
  await inside('close')
  await click('select:1')
  await click('select:2')
  await click('compare')
  assert.equal(await page.locator('.compare .box img').count(), 2)
  await click('go:2')
  assert.equal(await page.locator('.compare .box img').count(), 2)
  assert.match(await page.locator('.comparison-caption').innerText(), /LoRA/)
  assert.deepEqual(errors, [])
  console.log(
    `UX03 passed in ${browser.version()}: ${views} offline views, 3 journeys, 11 preview features`,
  )
} finally {
  await browser.close()
}
