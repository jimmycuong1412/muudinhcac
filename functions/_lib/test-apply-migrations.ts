// Setup file cho vitest workers pool: áp dụng migration D1 trước khi chạy test.
// Danh sách migration được nạp trong vitest.config.ts qua readD1Migrations và
// truyền vào binding TEST_MIGRATIONS.
import { applyD1Migrations, env, type D1Migration } from 'cloudflare:test';
import { beforeAll } from 'vitest';

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

// Khai báo kiểu cho binding test (D1 + danh sách migration).
// `env` của cloudflare:test có kiểu Cloudflare.Env, nên bổ sung vào namespace đó.
declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      IMAGES: R2Bucket;
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
