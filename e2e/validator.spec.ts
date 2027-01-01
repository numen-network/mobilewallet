import { expect, test, type Page } from '@playwright/test'

/** These tests use only the mock chain and a public development seed. */
const PASSWORD = 'correct horse battery'
const PHRASE = 'bottom drive obey lake curtain smoke basket hold race lonely fit walk'
const GRANDPA = `0x${'ab'.repeat(32)}`
const PROOF = `0x${'11'.repeat(64)}`

async function importAccount(page: Page, who: string, name: string) {
  await page.goto('/')
  await expect(page.getByText('Test data', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Import Wallet/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Seed', { exact: true }).fill(`${PHRASE}//${who}`)
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await dialog.getByLabel('Repeat password').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('button', { name: `Settings for ${name}` })).toBeVisible()
}

async function openValidator(page: Page, name: string) {
  await page.getByRole('button', { name: `Settings for ${name}` }).click()
  await page.getByRole('button', { name: 'Seat and session keys' }).click()
}

test('mobile validator settings show chain minimum, and reject old session keys', async ({ page }) => {
  await importAccount(page, 'Bob', 'Validator test')
  await openValidator(page, 'Validator test')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('200,000.0000 tNUMN', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Join the set' })).toBeDisabled()
  await dialog.getByRole('tab', { name: 'Session keys' }).click()
  await dialog.getByLabel('Keys', { exact: true }).fill(GRANDPA + 'cd'.repeat(32))
  await expect(dialog.getByText('Not the session keys this chain takes')).toBeVisible()
  await dialog.getByLabel('Keys', { exact: true }).fill(GRANDPA)
  await expect(dialog.getByText(GRANDPA, { exact: true })).toBeVisible()
  await dialog.getByLabel('Proof', { exact: true }).fill('0x1')
  await expect(dialog.getByRole('button', { name: 'Sign and send' })).toBeDisabled()
  await dialog.getByLabel('Proof', { exact: true }).fill(PROOF)
  await expect(dialog.getByRole('button', { name: 'Sign and send' })).toBeEnabled()
})

test('existing sitting validator displays bond and verified GRANDPA vote', async ({ page }) => {
  await importAccount(page, 'Alice', 'Sitting validator')
  await openValidator(page, 'Sitting validator')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('recorded this session')).toBeVisible()
  await expect(dialog.getByText('not scheduled yet')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Leave the set' })).toBeEnabled()
})

test('mock-only signing registers a key, bonds the chosen amount, and requests exit', async ({ page }) => {
  await importAccount(page, 'Charlie', 'Funded validator')
  await openValidator(page, 'Funded validator')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Session keys' }).click()
  await dialog.getByLabel('Keys', { exact: true }).fill(GRANDPA)
  await dialog.getByLabel('Proof', { exact: true }).fill(PROOF)
  await dialog.getByLabel('Account password').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Sign and send' }).click()
  await expect(page.getByText('Session keys registered')).toBeVisible()
  await openValidator(page, 'Funded validator')
  await dialog.getByRole('tab', { name: 'Seat' }).click()
  await dialog.getByLabel('Bond amount (tNUMN)').fill('210000')
  await dialog.getByLabel('Account password').fill(PASSWORD)
  await expect(dialog.getByRole('button', { name: 'Join the set' })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Join the set' }).click()
  await expect(page.getByText('Queued for the validator set')).toBeVisible()
  await openValidator(page, 'Funded validator')
  await expect(dialog.getByText('210,000.0000 tNUMN', { exact: true })).toBeVisible()
  await dialog.getByLabel('Account password').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Leave the set' }).click()
  await expect(page.getByText('Leaving the validator set')).toBeVisible()
  await openValidator(page, 'Funded validator')
  await expect(dialog.getByText('ExitRequested', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Join the set' })).toBeDisabled()
})
