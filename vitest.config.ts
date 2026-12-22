import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-pool-workers';
import react from '@vitejs/plugin-react';

// Đọc toàn bộ migration trong migrations/ để test áp vào D1 cục bộ (miniflare).
// Đường dẫn tương đối với gốc dự án (nơi vitest chạy).
const migrations = await readD1Migrations('migrations');

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        // Engine: pure TypeScript, no DOM.
        test: { name: 'engine', environment: 'node', include: ['src/engine/**/*.test.ts'] },
      },
      {
        plugins: [react()],
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['src/ui/**/*.test.{ts,tsx}'],
          setupFiles: ['src/ui/test-setup.ts'],
        },
      },
      {
        // Script nhập dữ liệu (Node ESM thuần, không DOM).
        test: { name: 'scripts', environment: 'node', include: ['scripts/**/*.test.mjs'] },
      },
      // API / Pages Functions: chạy trong workers pool thật với D1 (miniflare).
      // Pool-workers v4 dùng plugin cloudflareTest() thay cho defineWorkersProject.
      {
        plugins: [
          cloudflareTest({
            miniflare: {
              // Ngày tương thích cao nhất mà workerd test binary (miniflare alpha) đỡ được.
              // wrangler.toml thật vẫn dùng 2026-12-01 cho lúc deploy.
              compatibilityDate: '2026-08-22',
              compatibilityFlags: ['nodejs_compat'],
              d1Databases: { DB: 'team-builder-test' },
              r2Buckets: ['IMAGES'],
              // Chuyển danh sách migration vào môi trường test để setup áp dụng.
              bindings: { TEST_MIGRATIONS: migrations },
            },
          }),
        ],
        test: {
          name: 'functions',
          include: ['functions/**/*.test.ts'],
          setupFiles: ['functions/_lib/test-apply-migrations.ts'],
        },
      },
    ],
  },
});
