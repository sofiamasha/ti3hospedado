import { defineConfig, devices } from '@playwright/test'

const databaseUrl = process.env.TEST_DATABASE_URL
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('/req6_test')) {
  throw new Error('TEST_DATABASE_URL deve apontar para o banco isolado req6_test.')
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  // No CI também gera o relatório HTML (publicado como artefato do pipeline).
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: 'http://127.0.0.1:5176', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: [
    { command: 'npm run dev', cwd: '../back', url: 'http://127.0.0.1:8086/api/health',
      // SMTP_HOST vazio: os testes nunca enviam e-mail real, apenas imprimem no console.
      env: { DATABASE_URL: databaseUrl, PORT: '8086', SMTP_HOST: '' }, reuseExistingServer: false },
    { command: 'npm run dev -- --host 127.0.0.1 --port 5176', url: 'http://127.0.0.1:5176',
      env: { VITE_API_TARGET: 'http://127.0.0.1:8086' }, reuseExistingServer: false },
  ],
})
