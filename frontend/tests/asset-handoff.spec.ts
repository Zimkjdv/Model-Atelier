import { chooseSourceImage } from './checkpoint-studio'
import { test, expect } from '@playwright/test'

test('cached text studio keeps its full form when source handoff is cancelled', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/qa/state')).json()
  const input = await (await request.get('/api/assets/' + state.asset_id + '/image')).body()
  const source = await (
    await request.post('/api/assets?filename=fresh-source.png', {
      data: input,
      headers: { 'Content-Type': 'image/png' },
    })
  ).json()
  await page.goto('/#/studio/checkpoint')
  await page.locator('#draft-prompt').fill('keep my text creation settings')
  await expect(page.locator('#checkpoint-workflow')).toHaveValue('text2image')
  await page.getByRole('navigation').getByRole('button', { name: '參考素材', exact: true }).click()
  const card = page
    .locator('.asset-card')
    .filter({ has: page.locator('[data-asset-cover="' + source.id + '"]') })
  page.once('dialog', (event) => event.dismiss())
  await card.getByRole('button', { name: '用於創作', exact: true }).click()
  await expect(page.locator('#checkpoint-workflow')).toHaveValue('text2image')
  await expect(page.locator('#draft-prompt')).toHaveValue('keep my text creation settings')
  await page.getByRole('navigation').getByRole('button', { name: '參考素材', exact: true }).click()
  page.once('dialog', (event) => event.accept())
  await card.getByRole('button', { name: '用於創作', exact: true }).click()
  await expect(page.locator('#checkpoint-workflow')).toHaveValue('image2image')
  await expect(page.locator('#image-asset')).toHaveJSProperty('value', source.id)
  await expect(page.locator('#draft-prompt')).toHaveValue('keep my text creation settings')
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(state.prompts)
})

for (const style of ['簡潔模式', '完整模式'])
  test(
    style + ' hands one asset to six workflows without changing its classification or submitting',
    async ({ page, request }, info) => {
      const before = await (await request.get('/qa/state')).json()
      const id = before.asset_id
      const asset = await (await request.get('/api/assets/' + id)).json()
      await page.goto('/#/assets')
      page.on('dialog', (d) => d.accept())
      await page.route('**/api/flux/components', async (route) => {
        const response = await route.fetch()
        await route.fulfill({ json: { ...(await response.json()), groups: {} } })
      })
      await page.locator('.app-topbar').getByRole('button', { name: style }).click()
      for (const [name, route, field, role] of [
        ['圖片重繪', 'checkpoint', '#image-asset', ''],
        ['局部修補', 'inpaint', '#inpaint-source', ''],
        ['結構引導', 'control', '#control-source', ''],
        ['畫風參考', 'reference', '#reference-source', 'style'],
        ['角色外觀參考', 'reference', '#reference-source', 'character'],
        ['FLUX VAE 圖生圖', 'flux', '#flux-extension-image', 'image'],
      ] as const) {
        await page.goto('/#/assets')
        const cover = page.locator('[data-asset-cover="' + id + '"]')
        await cover.click()
        const dialog = page.locator('.asset-dialog')
        await expect(dialog.locator('.asset-shortcuts button')).toHaveCount(6)
        if (name === '圖片重繪') {
          await dialog.locator('.asset-technical-details summary').click()
          await expect(dialog.locator('.asset-technical-details')).toContainText('exif_transpose')
          await dialog.locator('.asset-technical-details summary').click()
          const saving = page.waitForEvent('download')
          await dialog.getByRole('link', { name: '下載 PNG' }).click()
          const download = await saving
          const chunks: Buffer[] = []
          for await (const chunk of await download.createReadStream()) chunks.push(chunk)
          expect(Buffer.concat(chunks)).toEqual(
            await (await request.get('/api/assets/' + id + '/image')).body(),
          )
          await page.screenshot({ path: info.outputPath('shortcuts.png') })
        }
        await dialog.getByRole('button', { name, exact: true }).click()
        await expect(page).toHaveURL(new RegExp('#/studio/' + route))
        await expect(page.locator(field)).toHaveJSProperty('value', id)
        if (role)
          await expect(
            page.locator(route === 'flux' ? '#flux-extension-kind' : '#reference-mode'),
          ).toHaveValue(role)
        if (route === 'flux')
          await expect(
            page
              .getByText(/請同步或補齊 FLUX 元件.*VAE 元件/)
              .filter({ visible: true })
              .first(),
          ).toBeVisible()
      }
      expect(await (await request.get('/api/assets/' + id)).json()).toEqual(asset)
      expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts)
    },
  )
test('missing and archived assets cannot be handed off, even if the library listing is stale', async ({
  page,
  request,
}) => {
  const { asset_id } = await (await request.get('/qa/state')).json()
  await page.route('**/api/assets/' + asset_id + '/image', (r) => r.abort(), { times: 1 })
  await page.goto('/#/assets')
  const cover = page.locator('[data-asset-cover="' + asset_id + '"]')
  await cover.click()
  const dialog = page.locator('.asset-dialog')
  await expect(dialog.getByRole('alert')).toContainText('檔案已遺失')
  await expect(dialog.locator('.asset-shortcuts button:disabled')).toHaveCount(6)
  await dialog.getByText('關閉', { exact: true }).click()
  await expect(cover).toBeFocused()
  await cover.click()
  await dialog.getByRole('button', { name: '封存素材' }).click()
  await expect(dialog.locator('.asset-shortcuts button:disabled')).toHaveCount(6)
  await dialog.getByRole('button', { name: '還原素材' }).click()
  const action = dialog.getByRole('button', { name: '局部修補' })
  await expect(action).toBeEnabled()
  await page.route('**/api/assets/' + asset_id, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ json: { ...(await response.json()), archived: true } })
  })
  await action.click()
  await expect(dialog.getByRole('alert')).toContainText('已封存')
  await expect(page).toHaveURL(/#\/assets/)
})

test('cancelling a different inpaint source preserves the draft, mask selection and original asset', async ({
  page,
  request,
}) => {
  const { asset_id, mask_asset_id } = await (await request.get('/qa/state')).json()
  await page.goto('/#/studio/inpaint')
  const source = page.locator('#inpaint-source')
  await chooseSourceImage(page, '#inpaint-source', asset_id)
  await page.locator('.studio-advanced > summary').click()
  const mask = page.locator('#inpaint-mask')
  await mask.selectOption(mask_asset_id)
  await page.goto('/#/assets')
  await page.locator('[data-asset-cover="' + mask_asset_id + '"]').click()
  const prompt = page.waitForEvent('dialog')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.locator('.asset-shortcuts').getByText('局部修補').click()
  expect((await prompt).message()).toContain('遮罩')
  await expect(source).toHaveJSProperty('value', asset_id)
  await expect(mask).toHaveValue(mask_asset_id)
})
