import { expect, Page, test } from '@playwright/test';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByTestId('login-email').fill('alice@acme.test');
  await page.getByTestId('login-password').fill('Password123!');
  await page.getByTestId('login-submit').click();
  await page.getByTestId('org-card-acme').click();
  await expect(page.getByTestId('project-row-WEB')).toBeVisible();
}

test('cria projeto, ambiente, sprint e move suítes na árvore', async ({ page }) => {
  await login(page);

  await page.getByTestId('new-project').click();
  await page.getByTestId('project-code').fill('fsbc');
  await expect(page.getByTestId('project-code')).toHaveValue('FSBC');
  await page.getByTestId('project-name').fill('Fisban Checkout');
  await page.getByTestId('project-submit').click();
  await expect(page.getByTestId('project-row-FSBC')).toBeVisible();

  await page.getByTestId('new-project').click();
  await page.getByTestId('project-code').fill('WEB');
  await page.getByTestId('project-name').fill('Duplicado');
  await page.getByTestId('project-submit').click();
  await expect(page.getByTestId('project-code-error')).toContainText(
    'Já existe um projeto com este código',
  );
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await page.getByTestId('project-row-FSBC').getByRole('link', { name: 'FSBC' }).click();
  await expect(page.getByTestId('project-context')).toContainText('FSBC');
  await page.getByTestId('nav-settings').click();
  await expect(page).toHaveURL(/\/acme\/p\/FSBC\/settings/);

  await page.getByTestId('tab-ambientes').click();
  await page.getByTestId('new-environment').click();
  await page.getByTestId('environment-name').fill('Preview QA2');
  await expect(page.getByTestId('environment-slug')).toHaveValue('preview-qa2');
  await page.getByTestId('environment-url').fill('https://preview.qa2.example');
  await page.getByTestId('environment-submit').click();
  await expect(page.getByTestId('environment-preview-qa2')).toContainText('Preview QA2');
  await expect(page.getByTestId('environment-preview-qa2')).toContainText('preview-qa2');

  await page.getByTestId('tab-sprints').click();
  await page.getByTestId('new-sprint').click();
  await page.getByTestId('sprint-name').fill('Sprint QA2');
  await page.getByTestId('sprint-start').fill('2026-12-01');
  await page.getByTestId('sprint-end').fill('2026-12-14');
  await page.getByTestId('sprint-status').selectOption('ACTIVE');
  await page.getByTestId('sprint-external').fill('JIRA-SPRINT-42');
  await page.getByTestId('sprint-submit').click();
  const sprint = page.locator('article').filter({ hasText: 'JIRA-SPRINT-42' });
  await expect(sprint).toBeVisible();
  await expect(sprint.getByText('Ativa', { exact: true })).toBeVisible();

  await page.getByTestId('nav-cases').click();
  await page.getByTestId('new-suite').click();
  await page.getByTestId('suite-name').fill('Regressão');
  await page.getByTestId('suite-submit').click();
  await expect(page.getByRole('treeitem', { name: 'Regressão' })).toBeVisible();

  await page.getByRole('button', { name: 'Ações de Regressão' }).click();
  await page.getByRole('menuitem', { name: 'Nova sub-suíte' }).click();
  await page.getByTestId('suite-name').fill('Pagamento');
  await page.getByTestId('suite-submit').click();
  await expect(page.getByRole('treeitem', { name: 'Pagamento' })).toHaveAttribute(
    'aria-level',
    '2',
  );

  await page.getByTestId('new-suite').click();
  await page.getByTestId('suite-name').fill('Fumaça');
  await page.getByTestId('suite-submit').click();

  const fumaca = page.getByRole('treeitem', { name: 'Fumaça' });
  const fumacaId = await fumaca.getAttribute('data-suite-id');
  expect(fumacaId).toBeTruthy();
  await page
    .getByTestId(`suite-drag-${fumacaId}`)
    .dragTo(page.getByRole('treeitem', { name: 'Regressão' }));
  await expect(page.getByRole('treeitem', { name: 'Fumaça' })).toHaveAttribute('aria-level', '2');

  const regressaoId = await page
    .getByRole('treeitem', { name: 'Regressão' })
    .getAttribute('data-suite-id');
  await page
    .getByTestId(`suite-drag-${regressaoId}`)
    .dragTo(page.getByRole('treeitem', { name: 'Pagamento' }));
  await expect(page.getByTestId('suite-cycle')).toHaveText(
    'Não é possível mover para dentro de uma sub-suíte',
  );
  await expect(page.getByRole('treeitem', { name: 'Regressão' })).toHaveAttribute(
    'aria-level',
    '1',
  );

  await page.getByRole('button', { name: 'Ações de Fumaça' }).click();
  await page.getByRole('menuitem', { name: 'Mover' }).click();
  await page.getByTestId('move-parent').selectOption({ label: 'Raiz' });
  await page.getByTestId('move-position').fill('0');
  await page.getByTestId('move-submit').click();
  await expect(page.getByRole('treeitem', { name: 'Fumaça' })).toHaveAttribute('aria-level', '1');
  await expect(page.getByRole('treeitem').first()).toContainText('Fumaça');

  await page.reload();
  await expect(page.getByRole('treeitem', { name: 'Fumaça' })).toHaveAttribute('aria-level', '1');
  await expect(page.getByRole('treeitem').first()).toContainText('Fumaça');
  await expect(page.getByRole('treeitem', { name: 'Pagamento' })).toHaveAttribute(
    'aria-level',
    '2',
  );

  await page.getByTestId('suite-tree').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('treeitem', { name: 'Regressão' })).toBeFocused();
});
