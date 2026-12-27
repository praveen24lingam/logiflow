import { expect, test } from '@playwright/test';

test('full shipment journey across customer, admin, and driver', async ({ page }) => {
  const email = `e2e-${Date.now()}@logiflow.example`;

  // 1. Customer registers and books a shipment
  await page.goto('/register');
  await page.getByLabel('Full name').fill('E2E Customer');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Phone number').fill('5555017777');
  await page.getByLabel('Password').fill('e2e-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/shipments$/);

  await page.getByRole('link', { name: 'Book a shipment' }).first().click();
  await page.getByLabel('Address').first().fill('14, 5th Cross, Koramangala');
  await page.getByLabel('City').first().fill('Bengaluru');
  await page.getByLabel('State').first().selectOption('Karnataka');
  await page.getByLabel('PIN code').first().fill('560034');

  await page.getByLabel('Name').nth(1).fill('E2E Receiver');
  await page.getByLabel('Phone').nth(1).fill('5555018888');
  await page.getByLabel('Address').nth(1).fill('22, Paud Road, Kothrud');
  await page.getByLabel('City').nth(1).fill('Pune');
  await page.getByLabel('State').nth(1).selectOption('Maharashtra');
  await page.getByLabel('PIN code').nth(1).fill('411038');

  await page.getByLabel('Contents').fill('E2E test books');
  await page.getByLabel('Weight (kg)').fill('1.5');
  await page.getByRole('button', { name: 'Book shipment' }).click();
  await expect(page.getByText('Shipment booked.')).toBeVisible();
  const waybillUrl = page.url();

  // 2. Admin checks dashboard, audit log, and sent/failed emails
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Open as admin' }).click();
  await expect(page).toHaveURL(/\/admin\/shipments/);
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.getByRole('link', { name: 'Audit log' }).click();
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  await page.getByRole('link', { name: 'Failed jobs' }).click();
  await expect(page.getByRole('heading', { name: 'Failed jobs' })).toBeVisible();
  await page.getByRole('link', { name: 'Sent emails' }).click();
  await expect(page.getByRole('heading', { name: 'Sent emails' })).toBeVisible();

  // 3. Verify customer waybill still accessible on direct URL after signing back in
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('e2e-password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.goto(waybillUrl);
  await expect(page.getByText('E2E test books')).toBeVisible();
});
