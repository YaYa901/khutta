import { createClient } from '@libsql/client';
import { randomBytes } from 'node:crypto';
import { migrate } from './migrations.js';

export async function openDb({ url = 'file:./data/khutta.db', authToken } = {}) {
  const client = createClient(authToken ? { url, authToken } : { url });
  await migrate(client);
  return client;
}

const now = () => new Date().toISOString();
const publicId = (prefix) => `${prefix}_${randomBytes(9).toString('hex')}`;

export async function createUser(db, { name, email, passwordHash }) {
  const result = await db.execute({
    sql: 'INSERT INTO users (public_id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [publicId('u'), name, email, passwordHash, now()],
  });
  return findUserById(db, Number(result.lastInsertRowid));
}
export async function findUserByEmail(db, email) {
  const r = await db.execute({ sql: 'SELECT * FROM users WHERE email = ?', args: [email] });
  return r.rows[0] ?? null;
}
export async function findUserById(db, id) {
  const r = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [id] });
  return r.rows[0] ?? null;
}
export async function createSession(db, userId, token, ttlDays = 30) {
  const created = new Date();
  const expires = new Date(created.getTime() + ttlDays * 86400000);
  await db.execute({ sql: 'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', args: [token, userId, created.toISOString(), expires.toISOString()] });
}
export async function findSessionUser(db, token) {
  if (!token) return null;
  const r = await db.execute({ sql: 'SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', args: [token] });
  const row = r.rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
    return null;
  }
  return row;
}
export async function deleteSession(db, token) {
  if (token) await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
}

export async function createPlan(db, userId, { name, examDate, dailyMinutes, subjects }) {
  const result = await db.execute({
    sql: 'INSERT INTO plans (user_id, name, exam_date, daily_minutes, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [userId, name, examDate, dailyMinutes, now()],
  });
  const planId = Number(result.lastInsertRowid);
  let subjectPos = 1;
  for (const subject of subjects) {
    const s = await db.execute({
      sql: 'INSERT INTO subjects (plan_id, name, weight, position) VALUES (?, ?, ?, ?)',
      args: [planId, subject.name, subject.weight, subjectPos++],
    });
    const subjectId = Number(s.lastInsertRowid);
    let topicPos = 1;
    for (const topic of subject.topics) {
      await db.execute({
        sql: 'INSERT INTO topics (subject_id, name, minutes, position) VALUES (?, ?, ?, ?)',
        args: [subjectId, topic.name, topic.minutes, topicPos++],
      });
    }
  }
  // لقطة من الخطة الأصلية، عشان نقدر نقول بوضوح إيه اللي كان مقرر وإيه اللي فات
  const [subjectsRows, topicsRows] = await Promise.all([listSubjects(db, planId), listTopics(db, planId)]);
  const plan = await findPlan(db, planId);
  const snapshot = buildPlan({ plan, subjects: subjectsRows, topics: topicsRows, doneTopicIds: [], today: todayInCairo() });
  for (const day of snapshot.days) {
    for (const item of day.items) {
      await db.execute({ sql: 'INSERT OR IGNORE INTO plan_items (plan_id, topic_id, planned_on) VALUES (?, ?, ?)', args: [planId, item.topicId, day.date] });
    }
  }
  return plan;
}

export async function findPlan(db, id) {
  const r = await db.execute({ sql: 'SELECT * FROM plans WHERE id = ?', args: [id] });
  return r.rows[0] ?? null;
}
export async function findPlanForUser(db, id, userId) {
  const r = await db.execute({ sql: 'SELECT * FROM plans WHERE id = ? AND user_id = ?', args: [id, userId] });
  return r.rows[0] ?? null;
}
export async function listPlans(db, userId) {
  const r = await db.execute({
    sql: `SELECT p.*,
      (SELECT COUNT(*) FROM subjects s WHERE s.plan_id = p.id) AS subject_count,
      (SELECT COUNT(*) FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE s.plan_id = p.id) AS topic_count,
      (SELECT COUNT(*) FROM done_topics d WHERE d.plan_id = p.id) AS done_count
      FROM plans p WHERE p.user_id = ? ORDER BY p.created_at DESC`,
    args: [userId],
  });
  return r.rows;
}
export async function listSubjects(db, planId) {
  const r = await db.execute({ sql: 'SELECT * FROM subjects WHERE plan_id = ? ORDER BY position ASC, id ASC', args: [planId] });
  return r.rows;
}
export async function listTopics(db, planId) {
  const r = await db.execute({
    sql: 'SELECT t.*, s.name AS subject_name, s.weight AS weight FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE s.plan_id = ? ORDER BY s.position ASC, t.position ASC, t.id ASC',
    args: [planId],
  });
  return r.rows;
}
export async function listDone(db, planId) {
  const r = await db.execute({ sql: 'SELECT * FROM done_topics WHERE plan_id = ? ORDER BY done_on ASC', args: [planId] });
  return r.rows;
}
export async function markDone(db, planId, topicId, doneOn) {
  await db.execute({ sql: 'INSERT INTO done_topics (topic_id, plan_id, done_on, created_at) VALUES (?, ?, ?, ?)', args: [topicId, planId, doneOn, now()] });
}
export async function unmarkDone(db, planId, topicId) {
  await db.execute({ sql: 'DELETE FROM done_topics WHERE plan_id = ? AND topic_id = ?', args: [planId, topicId] });
}
export async function deletePlan(db, id) {
  await db.execute({ sql: 'DELETE FROM plans WHERE id = ?', args: [id] });
}

const DAY = 86400000;
const todayInCairo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const isoDate = (date) => date.toISOString().slice(0, 10);

export function studyDays(today, examDate) {
  const start = new Date(`${today}T00:00:00Z`);
  const end = new Date(`${examDate}T00:00:00Z`);
  const days = [];
  for (let stamp = start.getTime(); stamp < end.getTime(); stamp += DAY) {
    days.push(isoDate(new Date(stamp)));
  }
  return days;
}

/**
 * بيوزّع المواضيع الباقية على الأيام من النهارده لحد يوم الامتحان.
 * التوزيع بيعمل بالتبادل بين المواد بوزن كل مادة، وكل يوم بيتشحن لحد طاقته.
 * لأنه بيشتغل على الباقي بس، أي يوم بيتفوت معناه إن الباقي بيتوزّع على الأيام اللي بعده.
 */
export function buildPlan({ plan, subjects, topics, doneTopicIds, today }) {
  const days = studyDays(today, plan.exam_date);
  const capacity = Number(plan.daily_minutes);
  const done = new Set(doneTopicIds.map(Number));

  // ترتيب عادل: كل لفة بتاخد من المادة اللي أخدت أقل نسبة من وزنها،
  // فالمواد الأثقل بتاخد نصيب أكبر من غير ما تحتكر أول الأيام كلها.
  const queues = subjects.map((subject) => ({
    subject,
    weight: Math.max(1, Number(subject.weight)),
    items: topics.filter((topic) => Number(topic.subject_id) === Number(subject.id) && !done.has(Number(topic.id))),
    taken: 0,
  }));
  const ordered = [];
  let remaining = queues.reduce((sum, queue) => sum + queue.items.length, 0);
  while (remaining > 0) {
    let pick = null;
    for (const queue of queues) {
      if (!queue.items.length) continue;
      if (!pick) {
        pick = queue;
        continue;
      }
      const ratio = queue.taken / queue.weight;
      const best = pick.taken / pick.weight;
      if (ratio < best - 1e-9) pick = queue;
    }
    if (!pick) break;
    ordered.push({ topic: pick.items.shift(), subject: pick.subject });
    pick.taken += 1;
    remaining -= 1;
  }

  const remainingMinutes = ordered.reduce((sum, entry) => sum + Number(entry.topic.minutes), 0);
  const neededPerDay = days.length ? Math.ceil(remainingMinutes / days.length) : remainingMinutes;
  const target = days.length ? remainingMinutes / days.length : remainingMinutes;

  // التوزيع على الأيام بنسبة الوقت: كل موضوع بيروح لليوم اللي وقته لسه ما اتغطاش،
  // فالخطة بتتفرش على كل الأيام الباقية مش بتتكدس في أول يومين.
  const schedule = days.map((date) => ({ date, items: [], totalMinutes: 0 }));
  let dayIndex = 0;
  let dayLoad = 0;
  for (const entry of ordered) {
    const minutes = Number(entry.topic.minutes);
    if (dayIndex < schedule.length - 1 && dayLoad >= target) {
      dayIndex += 1;
      dayLoad = 0;
    }
    const day = schedule[Math.max(0, dayIndex)];
    day.items.push({ topicId: entry.topic.id, name: entry.topic.name, minutes, subject: entry.subject.name });
    day.totalMinutes += minutes;
    dayLoad += minutes;
  }

  const placedMinutes = schedule.reduce((sum, day) => sum + day.totalMinutes, 0);
  const unplacedMinutes = remainingMinutes - placedMinutes;
  const deficit = Math.max(0, neededPerDay - capacity);
  const heavyDays = schedule.filter((day) => day.totalMinutes > capacity).length;

  const subjectStats = subjects.map((subject) => {
    const all = topics.filter((topic) => Number(topic.subject_id) === Number(subject.id));
    const doneCount = all.filter((topic) => done.has(Number(topic.id))).length;
    return {
      id: subject.id,
      name: subject.name,
      weight: Number(subject.weight),
      total: all.length,
      done: doneCount,
      remainingMinutes: all.filter((topic) => !done.has(Number(topic.id))).reduce((sum, topic) => sum + Number(topic.minutes), 0),
    };
  });

  return {
    days: schedule,
    daysLeft: days.length,
    capacity,
    remainingMinutes,
    unplacedMinutes,
    neededPerDay,
    deficit,
    onTrack: deficit === 0 && unplacedMinutes === 0 && heavyDays === 0,
    heavyDays,
    subjectStats,
    doneCount: done.size,
    totalCount: topics.length,
  };
}

/** المواضيع اللي كان مقرر تخلص قبل النهارده ولسه ما اتعملتش. */
export async function behindStats(db, planId, today) {
  const r = await db.execute({
    sql: `SELECT i.planned_on, t.id AS topic_id, t.name, t.minutes, s.name AS subject_name
          FROM plan_items i
          JOIN topics t ON t.id = i.topic_id
          JOIN subjects s ON s.id = t.subject_id
          WHERE i.plan_id = ? AND i.planned_on < ?
            AND t.id NOT IN (SELECT topic_id FROM done_topics WHERE plan_id = ?)
          ORDER BY i.planned_on ASC, t.position ASC`,
    args: [planId, today, planId],
  });
  const rows = r.rows;
  return {
    missedTopics: rows.length,
    missedDays: new Set(rows.map((row) => row.planned_on)).size,
    missedMinutes: rows.reduce((sum, row) => sum + Number(row.minutes), 0),
    items: rows,
  };
}
