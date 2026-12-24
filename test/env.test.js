import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnvFile } from '../src/env.js';

test('قراءة .env من غير ما نلمس متغيرات موجودة', () => {
  const dir = mkdtempSync(join(tmpdir(), 'khutta-env-'));
  const path = join(dir, '.env');
  writeFileSync(path, '# تعليق\nPORT=4123\nKHUTTA_TEST_VALUE="abc"\nسطر غلط\nDATABASE_URL=file:./x.db\n');
  process.env.PORT = '5000';
  delete process.env.KHUTTA_TEST_VALUE;
  const loaded = loadEnvFile(path);
  assert.equal(process.env.PORT, '5000');
  assert.equal(loaded.PORT, undefined);
  assert.equal(process.env.KHUTTA_TEST_VALUE, 'abc');
  assert.equal(process.env.DATABASE_URL, 'file:./x.db');
  delete process.env.KHUTTA_TEST_VALUE;
  delete process.env.DATABASE_URL;
});

test('ملف مش موجود مبيبوظش حاجة', () => {
  const loaded = loadEnvFile(join(tmpdir(), 'khutta-nope', '.env'));
  assert.deepEqual(loaded, {});
});
