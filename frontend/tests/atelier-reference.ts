import { expect, type Page, type Locator } from '@playwright/test'

export const preview = new URL('../../docs/ui-redesign/atelier-preview.html', import.meta.url)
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

export async function referencePage(page: Page, name: string) {
  await page.goto(preview.href)
  await page.locator('nav button').nth(pages.indexOf(name)).click()
}

// The prototype uses auto-fit. A local catalog can have a different number of entries.
export async function cardGeometry(collection: Locator, reference: Locator) {
  const dimensions = await reference.evaluate((element) => {
    const grid = getComputedStyle(element)
    return {
      width: element.getBoundingClientRect().width,
      gap: parseFloat(grid.columnGap),
      tracks: grid.gridTemplateColumns.split(' ').length,
    }
  })
  const articles = collection.locator(':scope > article')
  const columns = Math.min(await articles.count(), dimensions.tracks)
  expect(columns).toBeGreaterThan(0)
  const widths = await collection.evaluate((element) =>
    getComputedStyle(element).gridTemplateColumns.split(' ').map(parseFloat),
  )
  expect(widths.filter(Boolean)).toHaveLength(columns)
  const width = (dimensions.width - dimensions.gap * (columns - 1)) / columns
  expect((await articles.first().boundingBox())!.width).toBeCloseTo(width, 0)
}
