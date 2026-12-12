import { expect, type Locator, type Page } from '@playwright/test'

export async function expandDetails(details: Locator) {
  await expect(details).toBeVisible()
  if ((await details.getAttribute('open')) === null) {
    await details.locator(':scope > summary').click()
    await expect(details).toHaveAttribute('open', '')
  }
}

export async function loadCheckpointDraft(page: Page, title: string) {
  await page.goto('/#/studio/checkpoint')
  const drafts = page.locator('.saved-drafts')
  await expandDetails(drafts)
  await drafts
    .locator('.draft-row')
    .filter({ has: page.getByText(title, { exact: true }) })
    .click()
  const discard = page.getByRole('button', { name: '捨棄變更並載入', exact: true })
  if (await discard.isVisible()) await discard.click()
  await expect(page.locator('#draft-title')).toHaveValue(title)
}

export async function chooseCheckpoint(page: Page, name: string) {
  if ((await page.locator('html').getAttribute('data-ui')) === 'advanced') {
    await page.locator('select[data-preflight-field=checkpoint]:visible').selectOption(name)
    return
  }
  const card = page.locator('.model-choice:visible')
  await card.click()
  const dialog = page.getByRole('dialog', { name: '圖文選模' })
  await dialog.locator('.picker-options button[value="' + name + '"]').click()
  await dialog.getByRole('button', { name: '只換模型' }).click()
  await expect(card).toHaveJSProperty('value', name)
}

export async function switchArchitecture(page: Page, name: string) {
  const card = page.locator('.studio-model-card:visible').first()
  await expect(card).toBeEnabled()
  await card.press('Enter')
  const architectures = page.getByRole('group', { name: '模型執行架構' })
  await architectures.getByRole('button', { name, exact: true }).click()
  await expect(architectures).toBeHidden()
}
