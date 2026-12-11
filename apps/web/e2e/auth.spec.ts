import { expect, Page, test } from '@playwright/test';

const PASSWORD = 'Password123!';

async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto('/login');
  await page.getByTestId('login-email').fill(email);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}

test('rejeita credenciais inválidas e entra com as válidas', async ({ page }) => {
  await login(page, 'alice@acme.test', 'senha-errada');
  await expect(page.getByTestId('login-error')).toHaveText('E-mail ou senha inválidos');
  await expect(page.getByTestId('sso-button')).toBeDisabled();

  await login(page, 'alice@acme.test');
  await expect(page.getByRole('heading', { name: 'Suas organizações' })).toBeVisible();
  await expect(page.getByTestId('org-card-acme')).toBeVisible();
  await expect(page.getByTestId('org-card-globex')).toBeVisible();
});

test('trocar a organização atualiza os projetos visíveis', async ({ page }) => {
  await login(page, 'alice@acme.test');
  await page.getByTestId('org-card-acme').click();
  await expect(page.getByTestId('project-row-WEB')).toBeVisible();
  await expect(page.getByTestId('project-row-API')).toBeVisible();
  await expect(page.getByTestId('project-row-PAY')).toHaveCount(0);

  await page.getByTestId('org-switcher').selectOption({ label: 'Globex' });
  await expect(page).toHaveURL(/\/globex\/projects/);
  await expect(page.getByTestId('project-row-BILL')).toBeVisible();
  await expect(page.getByTestId('project-row-WEB')).toHaveCount(0);
  await expect(page.getByTestId('project-row-API')).toHaveCount(0);
});

test('owner convida um membro e concede e revoga o papel no projeto', async ({ page }) => {
  const email = `convidado-${Date.now()}@acme.test`;
  await login(page, 'alice@acme.test');
  await page.getByTestId('org-card-acme').click();
  await page.getByTestId('nav-members').click();
  await page.getByTestId('invite-open').click();
  await page.getByTestId('invite-name').fill('Convidado E2E');
  await page.getByTestId('invite-email').fill(email);
  await page.getByTestId('invite-submit').click();
  const invitePath = await page.getByTestId('invite-link').getAttribute('href');
  expect(invitePath).toContain('/invitations/');
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.goto(invitePath!);
  await page.getByTestId('accept-password').fill(PASSWORD);
  await page.getByTestId('accept-submit').click();
  await expect(page.getByTestId('accept-success')).toBeVisible();
  await page.goto('/acme/members');
  await expect(page.getByTestId(`member-row-${email}`)).toBeVisible();

  await page.getByTestId(`member-row-${email}`).click();
  await expect(page.getByTestId('member-drawer')).toBeVisible();
  await page.getByTestId('project-role-WEB').selectOption('VIEWER');
  await expect(page.getByTestId('project-role-WEB')).toHaveValue('VIEWER');
  await page.getByTestId('project-role-WEB').selectOption('');
  await expect(page.getByTestId('project-role-WEB')).toHaveValue('');
});

test('membro sem vínculo não vê projetos e o acesso direto é bloqueado', async ({ page }) => {
  await login(page, 'alice@acme.test');
  await page.getByTestId('org-card-acme').click();
  const projectId = await page.getByTestId('project-row-WEB').getAttribute('data-project-id');
  expect(projectId).toBeTruthy();
  await page.getByTestId('logout').click();
  await expect(page).toHaveURL(/\/login/);

  await login(page, 'bob@acme.test');
  await expect(page.getByTestId('projects-empty')).toBeVisible();
  await expect(page.getByTestId('nav-members')).toHaveCount(0);
  await page.goto(`/acme/projects/${projectId}`);
  await expect(page.getByTestId('project-blocked')).toContainText('Não encontramos este projeto.');
});
