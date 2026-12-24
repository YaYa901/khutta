import express from 'express';
import { loadEnvFile } from './src/env.js';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as store from './src/db.js';
import {
  hashPassword,
  verifyPassword,
  newToken,
  parseCookies,
  sessionCookie,
  clearCookie,
  validateSignup,
} from './src/auth.js';
import {
  landingPage,
  authPage,
  dashboardPage,
  newPlanPage,
  planPage,
  sharePage,
  privacyPage,
  notFoundPage,
} from './src/views.js';

loadEnvFile();

const here = dirname(fileURLToPath(import.meta.url));
const CAIRO = 'Africa/Cairo';
const SECURE_COOKIES = process.env.NODE_ENV === 'production';
const MAX_TOPICS = 200;

/** تاريخ النهارده في القاهرة بصيغة YYYY-MM-DD. */
export function todayInCairo(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function limiter({ limit = 60, windowMs = 60_000 } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const stamp = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || stamp - bucket.start > windowMs) {
      buckets.set(key, { start: stamp, count: 1 });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      if (req.path.startsWith('/api/')) return res.status(429).json({ ok: false, error: 'rate_limited', message: 'حاول تاني بعد شوية.' });
      return res.status(429).type('text').send('حاول تاني بعد شوية.');
    }
    next();
  };
}

const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

export function validatePlanInput(payload, today = todayInCairo()) {
  const errors = [];
  const name = String(payload?.name ?? '').trim().replace(/\s+/g, ' ');
  const examDate = String(payload?.examDate ?? '').trim();
  const dailyMinutes = Number(payload?.dailyMinutes);
  if (name.length < 2) errors.push('اكتب اسم الخطة أو اسم الامتحان.');
  if (name.length > 80) errors.push('اسم الخطة طويل أوي (٨٠ حرف كحد أقصى).');
  if (!isDate(examDate)) errors.push('اختار تاريخ الامتحان.');
  else {
    const gap = daysBetween(today, examDate);
    if (gap < 0) errors.push('تاريخ الامتحان عدّى. اختار تاريخ جاي.');
    if (gap > 400) errors.push('التاريخ بعيد أوي، خليها في حدود سنة.');
  }
  if (!Number.isInteger(dailyMinutes) || dailyMinutes < 15 || dailyMinutes > 720) errors.push('الوقت اليومي لازم يكون بين ١٥ دقيقة و١٢ ساعة.');

  const subjectsInput = Array.isArray(payload?.subjects) ? payload.subjects : [];
  if (!subjectsInput.length) errors.push('ضيف مادة واحدة على الأقل.');
  if (subjectsInput.length > 8) errors.push('٨ مواد كتير على خطة واحدة.');

  let topicCount = 0;
  const subjects = subjectsInput.map((subject, index) => {
    const subjectName = String(subject?.name ?? '').trim().replace(/\s+/g, ' ');
    const weight = Number(subject?.weight);
    if (subjectName.length < 2) errors.push(`اسم المادة رقم ${index + 1} مش مكتوب.`);
    if (subjectName.length > 60) errors.push(`اسم المادة "${subjectName.slice(0, 20)}…" طويل.`);
    if (!Number.isInteger(weight) || weight < 1 || weight > 5) errors.push(`وزن مادة "${subjectName}" لازم يكون من ١ لـ ٥.`);
    const topicsInput = Array.isArray(subject?.topics) ? subject.topics : [];
    if (!topicsInput.length) errors.push(`مادة "${subjectName}" من غير مواضيع.`);
    if (topicsInput.length > 40) errors.push(`مواضيع مادة "${subjectName}" كتير (٤٠ كحد أقصى).`);
    const topics = topicsInput.map((topic) => {
      const topicName = String(topic?.name ?? '').trim().replace(/\s+/g, ' ');
      const minutes = Number(topic?.minutes);
      if (topicName.length < 2) errors.push(`في موضوع من غير اسم في مادة "${subjectName}".`);
      if (topicName.length > 120) errors.push(`اسم الموضوع في "${subjectName}" طويل (١٢٠ حرف كحد أقصى).`);
      if (!Number.isInteger(minutes) || minutes < 10 || minutes > 600) errors.push(`مدة موضوع "${topicName || '—'}" لازم تكون من ١٠ دقايق لـ ١٠ ساعات.`);
      return { name: topicName, minutes };
    });
    topicCount += topics.length;
    return { name: subjectName, weight, topics };
  });
  if (topicCount > MAX_TOPICS) errors.push(`عدد المواضيع ${topicCount} أكبر من الحد (${MAX_TOPICS}).`);
  return { errors, value: { name, examDate, dailyMinutes, subjects } };
}

export function createApp({ db, secureCookies = SECURE_COOKIES, clock = () => new Date() } = {}) {
  const app = express();
  const today = () => todayInCairo(clock());
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    );
    next();
  });
  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(express.static(join(here, 'public'), { maxAge: '1h', index: false }));

  // حماية CSRF: توكن في كوكي + نفس القيمة في الفورم أو الهيدر
  app.use((req, res, next) => {
    const cookies = parseCookies(req.headers.cookie || '');
    let csrf = cookies.ct;
    if (!csrf || !/^[a-f0-9]{32,64}$/.test(csrf)) {
      csrf = randomBytes(24).toString('hex');
      const flags = ['Path=/', 'SameSite=Lax', 'Max-Age=2592000'];
      if (secureCookies) flags.push('Secure');
      res.append('Set-Cookie', `ct=${csrf}; ${flags.join('; ')}`);
    }
    req.csrf = csrf;
    req.cookies = cookies;
    next();
  });
  app.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const sent = req.get('x-csrf') || req.body?._csrf || '';
      if (String(sent) !== req.csrf) {
        return res.status(403).json({ ok: false, error: 'csrf', message: 'الصفحة قديمة، حدّثها وحاول تاني.' });
      }
    }
    next();
  });

  const loadUser = async (req, res, next) => {
    try {
      const user = await store.findSessionUser(db, parseCookies(req.headers.cookie || '').sid);
      req.user = user;
      res.locals.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
  app.use(loadUser);

  const requireUser = (req, res, next) => (req.user ? next() : res.redirect('/login'));
  const authLimiter = limiter({ limit: 20, windowMs: 10 * 60_000 });
  const writeLimiter = limiter({ limit: 120, windowMs: 60_000 });

  app.get('/healthz', (req, res) => res.json({ ok: true }));

  app.get('/', (req, res) => {
    res.type('html').send(landingPage({ user: req.user, csrf: req.csrf, today: today() }));
  });

  app.get('/privacy', (req, res) => {
    res.type('html').send(privacyPage({ user: req.user, csrf: req.csrf }));
  });

  app.get('/signup', (req, res) => {
    if (req.user) return res.redirect('/app');
    res.type('html').send(authPage({ mode: 'signup', csrf: req.csrf, errors: [], value: {} }));
  });

  app.post('/signup', authLimiter, async (req, res, next) => {
    try {
      const { errors, value } = validateSignup(req.body);
      if (errors.length) return res.status(400).type('html').send(authPage({ mode: 'signup', csrf: req.csrf, errors, value: req.body }));
      if (await store.findUserByEmail(db, value.email)) {
        return res.status(400).type('html').send(authPage({ mode: 'signup', csrf: req.csrf, errors: ['البريد ده مسجّل بالفعل. جرّب تدخل.'], value: req.body }));
      }
      const user = await store.createUser(db, { name: value.name, email: value.email, passwordHash: hashPassword(value.password) });
      const token = newToken();
      await store.createSession(db, user.id, token);
      res.append('Set-Cookie', sessionCookie(token, { secure: secureCookies }));
      res.redirect('/app');
    } catch (error) {
      next(error);
    }
  });

  app.get('/login', (req, res) => {
    if (req.user) return res.redirect('/app');
    res.type('html').send(authPage({ mode: 'login', csrf: req.csrf, errors: [], value: {} }));
  });

  app.post('/login', authLimiter, async (req, res, next) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      const user = await store.findUserByEmail(db, email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(400).type('html').send(authPage({ mode: 'login', csrf: req.csrf, errors: ['البريد أو كلمة المرور مش مطابقين.'], value: { email } }));
      }
      const token = newToken();
      await store.createSession(db, user.id, token);
      res.append('Set-Cookie', sessionCookie(token, { secure: secureCookies }));
      res.redirect('/app');
    } catch (error) {
      next(error);
    }
  });

  app.post('/logout', async (req, res, next) => {
    try {
      await store.deleteSession(db, parseCookies(req.headers.cookie || '').sid);
      res.append('Set-Cookie', clearCookie());
      res.redirect('/');
    } catch (error) {
      next(error);
    }
  });

  app.get('/app', requireUser, async (req, res, next) => {
    try {
      const plans = await store.listPlans(db, req.user.id);
      res.type('html').send(dashboardPage({ user: req.user, csrf: req.csrf, plans, today: today() }));
    } catch (error) {
      next(error);
    }
  });

  app.get('/app/new', requireUser, (req, res) => {
    res.type('html').send(newPlanPage({ user: req.user, csrf: req.csrf, today: today() }));
  });

  app.post('/api/plans', requireUser, writeLimiter, async (req, res, next) => {
    try {
      const { errors, value } = validatePlanInput(req.body, today());
      if (errors.length) return res.status(400).json({ ok: false, error: 'validation', errors });
      const plan = await store.createPlan(db, req.user.id, value);
      res.status(201).json({ ok: true, planId: plan.id, url: `/app/p/${plan.id}` });
    } catch (error) {
      next(error);
    }
  });

  const loadPlan = async (req, res, next) => {
    try {
      const plan = await store.findPlanForUser(db, Number(req.params.id), req.user.id);
      if (!plan) return res.status(404).type('html').send(notFoundPage({ user: req.user, csrf: req.csrf }));
      req.plan = plan;
      next();
    } catch (error) {
      next(error);
    }
  };

  app.get('/app/p/:id', requireUser, loadPlan, async (req, res, next) => {
    try {
      const [subjects, topics, doneRows, behind] = await Promise.all([
        store.listSubjects(db, req.plan.id),
        store.listTopics(db, req.plan.id),
        store.listDone(db, req.plan.id),
        store.behindStats(db, req.plan.id, today()),
      ]);
      const todayDate = today();
      const plan = { ...store.buildPlan({ plan: req.plan, subjects, topics, doneTopicIds: doneRows.map((row) => row.topic_id), today: todayDate }), behind };
      res.type('html').send(planPage({ user: req.user, csrf: req.csrf, plan: req.plan, computed: plan, subjects, topics, doneRows, today: todayDate, shareUrl: req.plan.share_token ? `/s/${req.plan.share_token}` : null }));
    } catch (error) {
      next(error);
    }
  });

  app.post('/app/p/:id/toggle', requireUser, loadPlan, writeLimiter, async (req, res, next) => {
    try {
      const topicId = Number(req.body?.topicId);
      const topics = await store.listTopics(db, req.plan.id);
      if (!topics.some((topic) => Number(topic.id) === topicId)) return res.status(400).json({ ok: false, error: 'unknown_topic' });
      const doneRows = await store.listDone(db, req.plan.id);
      const already = doneRows.some((row) => Number(row.topic_id) === topicId);
      if (already) await store.unmarkDone(db, req.plan.id, topicId);
      else await store.markDone(db, req.plan.id, topicId, today());
      res.json({ ok: true, done: !already });
    } catch (error) {
      next(error);
    }
  });

  app.post('/app/p/:id/share', requireUser, loadPlan, writeLimiter, async (req, res, next) => {
    try {
      let token = req.plan.share_token;
      if (!token) {
        token = newToken();
        await db.execute({ sql: 'UPDATE plans SET share_token = ? WHERE id = ?', args: [token, req.plan.id] });
      }
      res.json({ ok: true, url: `/s/${token}` });
    } catch (error) {
      next(error);
    }
  });

  app.post('/app/p/:id/delete', requireUser, loadPlan, writeLimiter, async (req, res, next) => {
    try {
      await store.deletePlan(db, req.plan.id);
      res.redirect('/app');
    } catch (error) {
      next(error);
    }
  });

  app.get('/s/:token', async (req, res, next) => {
    try {
      const token = String(req.params.token ?? '');
      if (!/^[a-f0-9]{64}$/.test(token)) return res.status(404).type('html').send(notFoundPage({ user: req.user, csrf: req.csrf }));
      const found = await db.execute({ sql: 'SELECT * FROM plans WHERE share_token = ?', args: [token] });
      const plan = found.rows[0];
      if (!plan) return res.status(404).type('html').send(notFoundPage({ user: req.user, csrf: req.csrf }));
      const [subjects, topics, doneRows] = await Promise.all([
        store.listSubjects(db, plan.id),
        store.listTopics(db, plan.id),
        store.listDone(db, plan.id),
      ]);
      const todayDate = today();
      const computed = store.buildPlan({ plan, subjects, topics, doneTopicIds: doneRows.map((row) => row.topic_id), today: todayDate });
      res.type('html').send(sharePage({ user: req.user, csrf: req.csrf, plan, computed, subjects, topics, doneRows, today: todayDate }));
    } catch (error) {
      next(error);
    }
  });

  app.use((req, res) => {
    res.status(404).type('html').send(notFoundPage({ user: req.user, csrf: req.csrf }));
  });

  app.use((error, req, res, next) => {
    console.error('[khutta]', error?.message);
    if (res.headersSent) return next(error);
    res.status(500).json({ ok: false, error: 'server_error', message: 'حصلت مشكلة عندنا. جرّب تاني.' });
  });

  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = await store.openDb({ url: process.env.DATABASE_URL || 'file:./data/khutta.db', authToken: process.env.DATABASE_AUTH_TOKEN });
  const app = createApp({ db });
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`khutta on :${port}`));
}
