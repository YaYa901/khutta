import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../server.js';

export const FIXED_NOW = new Date('2026-12-24T07:00:00Z'); // 24 ديسمبر 2026، 9 صباحاً في القاهرة

export async function startServer({ now = FIXED_NOW } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'khutta-test-'));
  const db = await openDb({ url: `file:${join(dir, 'test.db')}` });
  const app = createApp({ db, clock: () => now });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    db,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
    },
  };
}

export class Client {
  constructor(base) {
    this.base = base;
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
  }
  storeCookies(response) {
    const raw = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    for (const line of raw) {
      const [pair] = line.split(';');
      const index = pair.indexOf('=');
      if (index > 0) this.cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
    }
  }
  async request(path, { method = 'GET', body, headers = {}, form = false } = {}) {
    const init = { method, redirect: 'manual', headers: { ...headers } };
    const cookie = this.cookieHeader();
    if (cookie) init.headers.cookie = cookie;
    if (body !== undefined) {
      if (form) {
        init.headers['content-type'] = 'application/x-www-form-urlencoded';
        init.body = new URLSearchParams(body).toString();
      } else {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
    }
    const response = await fetch(`${this.base}${path}`, init);
    this.storeCookies(response);
    const text = await response.text();
    return { status: response.status, headers: response.headers, text, location: response.headers.get('location') };
  }
  get csrf() {
    return this.cookies.get('ct') ?? '';
  }
  async signup(name = 'منى', email = 'mona@example.com', password = 'khutta-demo-2026') {
    await this.request('/signup');
    const response = await this.request('/signup', { method: 'POST', form: true, body: { _csrf: this.csrf, name, email, password } });
    return response;
  }
  async login(email, password) {
    await this.request('/login');
    return this.request('/login', { method: 'POST', form: true, body: { _csrf: this.csrf, email, password } });
  }
  async createPlan(payload) {
    return this.request('/api/plans', { method: 'POST', headers: { 'x-csrf': this.csrf }, body: payload });
  }
}

export const samplePlan = {
  name: 'امتحان الفسيولوجي — ترم أول',
  examDate: '2026-12-30',
  dailyMinutes: 120,
  subjects: [
    { name: 'فسيولوجي', weight: 4, topics: [{ name: 'الدم', minutes: 60 }, { name: 'القلب', minutes: 50 }, { name: 'التنفس', minutes: 45 }] },
    { name: 'تشريح', weight: 2, topics: [{ name: 'العظام', minutes: 40 }, { name: 'العضلات', minutes: 35 }] },
  ],
};
