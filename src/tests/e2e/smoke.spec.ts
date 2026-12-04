import { expect, test } from '@playwright/test';

test('abre direto no painel de contagem, sem login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'CONTAGEM DE VEÍCULOS' })).toBeVisible();
});

test('navegação entre as três páginas', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Conferência' }).first().click();
  await expect(page.getByRole('heading', { name: 'Conferência' })).toBeVisible();
  await page.getByRole('link', { name: 'Histórico' }).first().click();
  await expect(page.getByRole('heading', { name: 'Histórico de contagens' })).toBeVisible();
});

test('layout sem rolagem horizontal', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
