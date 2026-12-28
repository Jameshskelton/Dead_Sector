import { defineConfig } from '@playwright/test';

const production=process.env.PRODUCTION==='1';
const url=production?'http://127.0.0.1:4173':'http://127.0.0.1:5173';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 60_000,
  use: {
    baseURL: url,
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: production?'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort':'npm run dev',
    url,
    reuseExistingServer: !production,
    timeout: 60_000,
  },
});