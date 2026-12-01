import { Locator, Page, expect, test } from '@playwright/test';

// Patient names may not contain digits (that is a status rule), so make them unique with letters.
function uniqueName(prefix: string): string {
  const letters = Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
  return `${prefix} ${letters}`;
}

function summaryCount(page: Page, status: 'Pending' | 'Checked' | 'Failed'): Locator {
  return page.getByTestId(`summary-count-${status}`);
}

async function readCount(page: Page, status: 'Pending' | 'Checked' | 'Failed'): Promise<number> {
  await expect(summaryCount(page, status)).not.toHaveText('…');
  return Number(await summaryCount(page, status).textContent());
}

async function createPatient(
  page: Page,
  values: { name: string; age: string; notes?: string; checkDatetime?: string; bloodGroup?: string },
): Promise<void> {
  await page.goto('/patients/new');
  await page.getByTestId('field-name').fill(values.name);
  await page.getByTestId('field-age').fill(values.age);
  await page.getByTestId('field-check-datetime').fill(values.checkDatetime ?? '2026-01-15T09:30:00');
  if (values.notes) {
    await page.getByTestId('field-notes').fill(values.notes);
  }
  if (values.bloodGroup) {
    await page.getByTestId(`blood-group-${values.bloodGroup}`).click();
  }
  await page.getByTestId('save-patient').click();
  await expect(page.getByTestId('patient-detail')).toBeVisible();
}

test('create shows the server-computed status in a toast, the detail page and the nav summary', async ({ page }) => {
  await page.goto('/patients');
  const checkedBefore = await readCount(page, 'Checked');

  const name = uniqueName('Urgent');
  await createPatient(page, { name, age: '42', notes: 'URGENT follow-up', bloodGroup: 'AB+' });

  await expect(page.getByTestId('toast').first()).toContainText('Saved — status: Checked');
  await expect(page.getByTestId('patient-detail').getByTestId('status-badge')).toHaveText('Checked');
  await expect(page.getByTestId('patient-detail')).toContainText('AB+');
  await expect(summaryCount(page, 'Checked')).toHaveText(String(checkedBefore + 1));
});

test('an age of 150 is a valid submission that comes back Failed', async ({ page }) => {
  await page.goto('/patients');
  const failedBefore = await readCount(page, 'Failed');

  await createPatient(page, { name: uniqueName('Elder'), age: '150' });

  await expect(page.getByTestId('toast').first()).toContainText('Saved — status: Failed');
  await expect(summaryCount(page, 'Failed')).toHaveText(String(failedBefore + 1));
});

test('client-side validation only blocks missing required fields', async ({ page }) => {
  await page.goto('/patients/new');
  await page.getByTestId('save-patient').click();
  await expect(page.getByText('Enter an age.')).toBeVisible();
  await expect(page.getByText('Enter the date and time of the check.')).toBeVisible();
  await expect(page).toHaveURL(/\/patients\/new$/);
});

test('edit moves the patient between statuses and the summary follows', async ({ page }) => {
  await createPatient(page, { name: uniqueName('Editable'), age: '30' });
  await expect(page.getByTestId('patient-detail').getByTestId('status-badge')).toHaveText('Pending');
  const pendingBefore = await readCount(page, 'Pending');
  const failedBefore = await readCount(page, 'Failed');

  await page.getByTestId('edit-patient').click();
  await expect(page.getByTestId('field-age')).toHaveValue('30');
  await page.getByTestId('field-age').fill('-3');
  await page.getByTestId('save-patient').click();

  await expect(page.getByTestId('patient-detail').getByTestId('status-badge')).toHaveText('Failed');
  await expect(summaryCount(page, 'Pending')).toHaveText(String(pendingBefore - 1));
  await expect(summaryCount(page, 'Failed')).toHaveText(String(failedBefore + 1));
});

test('delete asks for confirmation, then removes the patient everywhere', async ({ page }) => {
  const name = uniqueName('Doomed');
  await createPatient(page, { name, age: '50' });
  const detailUrl = page.url();
  const pendingBefore = await readCount(page, 'Pending');

  await page.getByTestId('delete-patient').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('patient-detail')).toBeVisible();

  await page.getByTestId('delete-patient').click();
  await page.getByTestId('confirm-delete').click();

  await expect(page).toHaveURL(/\/patients(\?.*)?$/);
  await expect(summaryCount(page, 'Pending')).toHaveText(String(pendingBefore - 1));
  await page.goto(detailUrl);
  await expect(page.getByTestId('not-found')).toContainText('Patient not found');
});

test('unknown patient id shows a friendly not-found state', async ({ page }) => {
  await page.goto('/patients/987654321');
  await expect(page.getByTestId('not-found')).toContainText('Patient not found');
});

test('search and page live in the URL and survive the detail round trip', async ({ page }) => {
  const prefix = uniqueName('Searchable').split(' ')[1];
  for (const suffix of ['a', 'b', 'c', 'd', 'e', 'f']) {
    await createPatient(page, { name: `Pat ${prefix}${suffix}`, age: '20' });
  }

  await page.goto('/patients');
  await page.getByTestId('search').fill(prefix);
  await expect(page).toHaveURL(new RegExp(`search=${prefix}`));
  await expect(page.getByTestId('patient-row').or(page.getByTestId('patient-card'))).toHaveCount(5);

  await page.getByRole('navigation', { name: 'Patient pages' }).getByRole('link', { name: '2', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`search=${prefix}.*page=2|page=2.*search=${prefix}`));
  await expect(page.getByTestId('patient-row').or(page.getByTestId('patient-card'))).toHaveCount(1);

  await page.reload();
  await expect(page.getByTestId('search')).toHaveValue(prefix);
  await expect(page.getByTestId('patient-row').or(page.getByTestId('patient-card'))).toHaveCount(1);

  await page.getByTestId('patient-row').or(page.getByTestId('patient-card')).first().getByRole('link').first().click();
  await expect(page.getByTestId('patient-detail')).toBeVisible();
  await page.getByTestId('back-to-list').click();
  await expect(page).toHaveURL(new RegExp(`page=2`));
  await expect(page.getByTestId('search')).toHaveValue(prefix);
});

test('layout choice persists across a refresh', async ({ page }) => {
  await createPatient(page, { name: uniqueName('Layout'), age: '33' });
  await page.goto('/patients');
  await page.getByTestId('layout-cards').click();
  await expect(page.getByTestId('patient-cards')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('patient-cards')).toBeVisible();
  await page.getByTestId('layout-table').click();
  await expect(page.getByTestId('patient-table')).toBeVisible();
});

test('batch import shows saved rows and failed rows with reasons', async ({ page }) => {
  await page.goto('/patients/import');
  const name = uniqueName('Imported');
  await page.getByTestId('import-text').fill(
    [
      'id,name,age,notes,check_datetime,blood_group',
      `,${name},40,"urgent, see today",2026-01-10T09:30:00,O+`,
      ',Bad Age,abc,,2026-01-10T09:30:00,',
      '987654321,Ghost,30,,2026-01-10T09:30:00,A+',
    ].join('\n'),
  );
  await page.getByTestId('run-import').click();

  const saved = page.getByTestId('import-success');
  const failed = page.getByTestId('import-failed');
  await expect(saved).toContainText(name);
  await expect(saved.getByTestId('status-badge')).toHaveText('Checked');
  await expect(failed).toContainText('not found');
  await expect(failed).toContainText('age');
});

test('batch import reports text that is neither JSON nor CSV', async ({ page }) => {
  await page.goto('/patients/import');
  await page.getByTestId('import-text').fill('[not json');
  await page.getByTestId('run-import').click();
  await expect(page.getByTestId('import-parse-error')).toContainText('Invalid JSON');
});

test('theme switch persists across a refresh', async ({ page }) => {
  await page.goto('/patients');
  const html = page.locator('html');
  const before = await html.getAttribute('data-bs-theme');
  await page.getByTestId('theme-toggle').click();
  const after = before === 'dark' ? 'light' : 'dark';
  await expect(html).toHaveAttribute('data-bs-theme', after);
  await page.reload();
  await expect(html).toHaveAttribute('data-bs-theme', after);
});
