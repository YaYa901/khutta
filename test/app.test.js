import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, studyDays } from '../src/db.js';
import { validatePlanInput, todayInCairo } from '../server.js';
import { startServer, Client, samplePlan } from './helpers.js';

const plan = { id: 1, exam_date: '2026-12-30', daily_minutes: 120 };
const subjects = [
  { id: 1, name: 'فسيولوجي', weight: 4 },
  { id: 2, name: 'تشريح', weight: 2 },
];
const topics = [
  { id: 11, subject_id: 1, name: 'الدم', minutes: 60 },
  { id: 12, subject_id: 1, name: 'القلب', minutes: 50 },
  { id: 13, subject_id: 1, name: 'التنفس', minutes: 45 },
  { id: 21, subject_id: 2, name: 'العظام', minutes: 40 },
  { id: 22, subject_id: 2, name: 'العضلات', minutes: 35 },
];

test('أيام المذاكرة من النهارده ليوم الامتحان، من غير يوم الامتحان', () => {
  assert.deepEqual(studyDays('2026-12-24', '2026-12-27'), ['2026-12-24', '2026-12-25', '2026-12-26']);
  assert.deepEqual(studyDays('2026-12-24', '2026-12-24'), []);
});

test('التوزيع بيملا الأيام بالترتيب من غير فجوات', () => {
  const result = buildPlan({ plan, subjects, topics, doneTopicIds: [], today: '2026-12-24' });
  const used = result.days.filter((day) => day.items.length);
  assert.equal(used.length, 5);
  assert.deepEqual(used.map((day) => day.date), ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']);
  assert.equal(result.days.at(-1).items.length, 0);
  assert.equal(result.remainingMinutes, 230);
  assert.equal(result.doneCount, 0);
  assert.equal(result.totalCount, 5);
  assert.equal(result.onTrack, true);
});

test('كل موضوع بيتحسب مرة واحدة والموضوع الأثقل بياخد أولوية', () => {
  const result = buildPlan({ plan, subjects, topics, doneTopicIds: [], today: '2026-12-24' });
  const placed = result.days.flatMap((day) => day.items.map((item) => item.topicId));
  assert.deepEqual([...placed].sort((a, b) => a - b), [11, 12, 13, 21, 22]);
  const order = result.days.flatMap((day) => day.items.map((item) => item.subject));
  assert.equal(order[0], 'فسيولوجي');
  assert.equal(order[1], 'تشريح');
  assert.equal(order.filter((name) => name === 'فسيولوجي').length, 3);
});

test('لما موضوع يخلص، الخطة بتتحسب من جديد على الباقي بس', () => {
  const before = buildPlan({ plan, subjects, topics, doneTopicIds: [], today: '2026-12-24' });
  const after = buildPlan({ plan, subjects, topics, doneTopicIds: [11, 12], today: '2026-12-24' });
  assert.equal(after.remainingMinutes, before.remainingMinutes - 110);
  assert.equal(after.doneCount, 2);
  assert.equal(after.days.flatMap((day) => day.items).length, 3);
  assert.ok(!after.days.flatMap((day) => day.items).some((item) => item.topicId === 11));
});

test('لو الوقت مش كفاية، بيقول كام دقيقة زيادة محتاجة في اليوم', () => {
  const tight = buildPlan({ plan: { ...plan, exam_date: '2026-12-26' }, subjects, topics, doneTopicIds: [], today: '2026-12-24' });
  assert.equal(tight.daysLeft, 2);
  assert.equal(tight.neededPerDay, 115);
  assert.equal(tight.deficit, 0);
  const tighter = buildPlan({ plan: { ...plan, exam_date: '2026-12-25', daily_minutes: 60 }, subjects, topics, doneTopicIds: [], today: '2026-12-24' });
  assert.equal(tighter.daysLeft, 1);
  assert.equal(tighter.neededPerDay, 230);
  assert.equal(tighter.deficit, 170);
  assert.equal(tighter.onTrack, false);
});

test('يوم واحد فيه موضوع أطول من الوقت اليومي بيتحسب كإشارة', () => {
  const result = buildPlan({ plan: { ...plan, daily_minutes: 30 }, subjects, topics: [{ id: 11, subject_id: 1, name: 'الدم', minutes: 60 }], doneTopicIds: [], today: '2026-12-24' });
  assert.equal(result.heavyDays, 1);
  assert.equal(result.onTrack, false);
});

test('التقدّم في كل مادة بيتحسب صح', () => {
  const result = buildPlan({ plan, subjects, topics, doneTopicIds: [11, 21], today: '2026-12-24' });
  const physiology = result.subjectStats.find((stat) => stat.name === 'فسيولوجي');
  const anatomy = result.subjectStats.find((stat) => stat.name === 'تشريح');
  assert.deepEqual({ done: physiology.done, total: physiology.total }, { done: 1, total: 3 });
  assert.deepEqual({ done: anatomy.done, total: anatomy.total }, { done: 1, total: 2 });
  assert.equal(physiology.remainingMinutes, 95);
  assert.equal(anatomy.remainingMinutes, 35);
});

test('التحقق بيرفض المدخلات الناقصة والغريبة', () => {
  const bad = validatePlanInput({ name: 'خ', examDate: '2026-12-01', dailyMinutes: 5, subjects: [] }, '2026-12-24');
  assert.ok(bad.errors.length >= 3);
  const good = validatePlanInput(samplePlan, '2026-12-24');
  assert.deepEqual(good.errors, []);
  assert.equal(good.value.subjects.length, 2);
  assert.equal(good.value.subjects[0].weight, 4);
});

test('تاريخ النهارده بيتحسب بتوقيت القاهرة', () => {
  assert.equal(todayInCairo(new Date('2026-12-24T21:30:00Z')), '2026-12-24');
  assert.equal(todayInCairo(new Date('2026-12-24T22:30:00Z')), '2026-12-25');
});

test('الصفحات العامة بتشتغل', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  const landing = await client.request('/');
  assert.equal(landing.status, 200);
  assert.match(landing.text, /خطة مذاكرة تتوزّع على الأيام/);
  const privacy = await client.request('/privacy');
  assert.equal(privacy.status, 200);
  assert.match(privacy.text, /scrypt/);
  const health = await client.request('/healthz');
  assert.equal(health.status, 200);
  assert.deepEqual(JSON.parse(health.text), { ok: true });
  const missing = await client.request('/nope');
  assert.equal(missing.status, 404);
});

test('الزائر مش بيوصل للخطط', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  const app = await client.request('/app');
  assert.equal(app.status, 302);
  assert.equal(app.location, '/login');
});

test('تسجيل حساب ثم إنشاء خطة ثم تعليم موضوع', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  const signup = await client.signup();
  assert.equal(signup.status, 302);
  assert.equal(signup.location, '/app');

  const created = await client.createPlan(samplePlan);
  assert.equal(created.status, 201);
  const { planId, url } = JSON.parse(created.text);
  assert.equal(url, `/app/p/${planId}`);

  const page = await client.request(url);
  assert.equal(page.status, 200);
  assert.match(page.text, /امتحان الفسيولوجي/);
  assert.match(page.text, /الدم/);
  assert.match(page.text, /باقي 6 أيام/);

  const before = server.db;
  const topicsRows = await before.execute({ sql: 'SELECT id FROM topics ORDER BY id ASC' });
  const firstTopic = topicsRows.rows[0].id;
  const toggled = await client.request(`/app/p/${planId}/toggle`, { method: 'POST', form: true, body: { _csrf: client.csrf, topicId: String(firstTopic) } });
  assert.equal(toggled.status, 200);
  assert.deepEqual(JSON.parse(toggled.text), { ok: true, done: true });

  const after = await client.request(url);
  assert.match(after.text, /1 من 5 موضوع/);

  const undone = await client.request(`/app/p/${planId}/toggle`, { method: 'POST', form: true, body: { _csrf: client.csrf, topicId: String(firstTopic) } });
  assert.deepEqual(JSON.parse(undone.text), { ok: true, done: false });
});

test('الخطة محمية: حد تاني مش بيشوفها ولا بيعدّل فيها', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const owner = new Client(server.base);
  await owner.signup('منى', 'mona@example.com');
  const created = await owner.createPlan(samplePlan);
  const { planId } = JSON.parse(created.text);

  const stranger = new Client(server.base);
  await stranger.signup('سامي', 'samy@example.com');
  const peek = await stranger.request(`/app/p/${planId}`);
  assert.equal(peek.status, 404);
  const edit = await stranger.request(`/app/p/${planId}/toggle`, { method: 'POST', form: true, body: { _csrf: stranger.csrf, topicId: '1' } });
  assert.equal(edit.status, 404);
  const remove = await stranger.request(`/app/p/${planId}/delete`, { method: 'POST', form: true, body: { _csrf: stranger.csrf } });
  assert.equal(remove.status, 404);
});

test('الطلبات من غير توكن CSRF بتترفض', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  await client.signup();
  const created = await client.createPlan(samplePlan);
  const { planId } = JSON.parse(created.text);
  const noToken = await client.request(`/app/p/${planId}/toggle`, { method: 'POST', form: true, body: { topicId: '1' } });
  assert.equal(noToken.status, 403);
  const wrongToken = await client.request(`/app/p/${planId}/toggle`, { method: 'POST', form: true, body: { _csrf: 'x'.repeat(32), topicId: '1' } });
  assert.equal(wrongToken.status, 403);
});

test('لينك المشاركة بيعرض الخطة للقراءة فقط', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const owner = new Client(server.base);
  await owner.signup();
  const created = await owner.createPlan(samplePlan);
  const { planId } = JSON.parse(created.text);
  const shared = await owner.request(`/app/p/${planId}/share`, { method: 'POST', headers: { 'x-csrf': owner.csrf } });
  assert.equal(shared.status, 200);
  const { url } = JSON.parse(shared.text);
  assert.match(url, /^\/s\/[a-f0-9]{64}$/);

  const guest = new Client(server.base);
  const page = await guest.request(url);
  assert.equal(page.status, 200);
  assert.match(page.text, /للقراءة فقط/);
  assert.ok(!page.text.includes('/toggle'), 'صفحة المشاركة ما فيهاش أدوات تعديل');
  const wrong = await guest.request('/s/deadbeef');
  assert.equal(wrong.status, 404);
});

test('حذف الخطة بيمسحها وبيمسح لينك المشاركة معاها', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  await client.signup();
  const created = await client.createPlan(samplePlan);
  const { planId } = JSON.parse(created.text);
  const shared = await client.request(`/app/p/${planId}/share`, { method: 'POST', headers: { 'x-csrf': client.csrf } });
  const { url } = JSON.parse(shared.text);
  const removed = await client.request(`/app/p/${planId}/delete`, { method: 'POST', form: true, body: { _csrf: client.csrf } });
  assert.equal(removed.status, 302);
  const gone = await client.request(url);
  assert.equal(gone.status, 404);
  const rows = await server.db.execute({ sql: 'SELECT COUNT(*) AS count FROM topics' });
  assert.equal(Number(rows.rows[0].count), 0);
});

test('الدخول بكلمة مرور غلط بيترفض', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  await client.signup('منى', 'mona@example.com', 'khutta-demo-2026');
  const other = new Client(server.base);
  const bad = await other.login('mona@example.com', 'wrong-password');
  assert.equal(bad.status, 400);
  const good = await other.login('mona@example.com', 'khutta-demo-2026');
  assert.equal(good.status, 302);
  assert.equal(good.location, '/app');
});

test('خطة بتاريخ عدّى بتترفض', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  await client.signup();
  const created = await client.createPlan({ ...samplePlan, examDate: '2026-12-01' });
  assert.equal(created.status, 400);
  const data = JSON.parse(created.text);
  assert.ok(data.errors.some((error) => error.includes('عدّى')));
});

test('الطلبات الغريبة على الـ API بترجع أخطاء مفهومة', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const client = new Client(server.base);
  await client.signup();
  const noBody = await client.request('/api/plans', { method: 'POST', headers: { 'x-csrf': client.csrf }, body: {} });
  assert.equal(noBody.status, 400);
  const huge = await client.request('/api/plans', { method: 'POST', headers: { 'x-csrf': client.csrf }, body: { ...samplePlan, subjects: Array.from({ length: 12 }, () => ({ name: 'مادة', weight: 3, topics: [{ name: 'موضوع', minutes: 30 }] })) } });
  assert.equal(huge.status, 400);
});
