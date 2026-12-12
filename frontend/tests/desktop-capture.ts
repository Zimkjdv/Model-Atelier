import { expect, type Page, type TestInfo } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'

export const sizes = [
  [1440, 900],
  [1280, 800],
  [1920, 1080],
] as const
export const recent = [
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
export const styles = ['簡潔模式', '完整模式']
export async function settle(page: Page) {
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

export async function capture(page: Page, info: TestInfo, name: string, selector: string) {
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
  const screen = page.viewportSize()
  if (!selector.includes('.result-viewport')) return { name, screen, ...geometry, issues }
  const image = page.locator(selector).first()
  // Check decoded output independently of the input size or selected workflow.
  await expect.soft(image, name).toHaveJSProperty('naturalWidth', 1672)
  await expect.soft(image, name).toHaveJSProperty('naturalHeight', 941)
  const submit = await page
    .locator('.generation-submit > button.primary:visible,.krea-submit > button.primary:visible')
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect()
      return {
        top: Math.round(r.y),
        bottom: Math.round(r.bottom),
        hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
      }
    })
  expect.soft(submit.hit, name + ' submit').toBeTruthy()
  expect.soft(submit.top, name + ' submit').toBeGreaterThanOrEqual(0)
  expect.soft(submit.bottom, name + ' submit').toBeLessThanOrEqual(screen!.height + 1)
  const disclosures = await page.locator('details[open]:visible > summary').allTextContents()
  return { name, screen, ...geometry, issues, submit, disclosures }
}

export async function previewMedia() {
  const html = await readFile('../docs/ui-redesign/atelier-preview-v3.html', 'utf8')
  const data = JSON.parse(
    html.match(/<script type="application\/json" id="images">(.+?)<\/script>/)![1],
  )
  return data as Record<string, string>
}
