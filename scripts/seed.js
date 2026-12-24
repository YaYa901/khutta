/**
 * بيانات تجريبية للتطوير والصور بس.
 * بيرفض يشتغل في الإنتاج عشان مفيش حسابات وهمية على نسخة حقيقية.
 */
import { openDb, createUser, createPlan, markDone } from '../src/db.js';
import { hashPassword } from '../src/auth.js';

if (process.env.NODE_ENV === 'production') {
  console.error('السكربت ده للتطوير بس. مش بيشتغل في الإنتاج.');
  process.exit(1);
}

const cairo = (offsetDays = 0) => {
  const base = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(base);
};

const url = process.env.DATABASE_URL || 'file:./data/khutta.db';
const db = await openDb({ url });

const email = 'mona@example.com';
const existing = await db.execute({ sql: 'SELECT id FROM users WHERE email = ?', args: [email] });
if (existing.rows.length) {
  console.log('الحساب التجريبي موجود بالفعل. مش هعمل حاجة.');
  process.exit(0);
}

const user = await createUser(db, { name: 'منى عبد الرحمن', email, passwordHash: hashPassword('khutta-demo-2026') });

const plan = await createPlan(db, user.id, {
  name: 'امتحان الفسيولوجي — ترم أول',
  examDate: cairo(4),
  dailyMinutes: 120,
  subjects: [
    { name: 'فسيولوجي', weight: 4, topics: [
      { name: 'الدم ووظائفه', minutes: 60 },
      { name: 'القلب والدورة الدموية', minutes: 55 },
      { name: 'الجهاز التنفسي', minutes: 45 },
      { name: 'الكلى والتوازن المائي', minutes: 40 },
    ] },
    { name: 'تشريح', weight: 3, topics: [
      { name: 'الجهاز العضلي', minutes: 50 },
      { name: 'الجهاز العصبي', minutes: 45 },
      { name: 'العظام والمفاصل', minutes: 40 },
    ] },
    { name: 'كيمياء حيوية', weight: 2, topics: [
      { name: 'الإنزيمات', minutes: 35 },
      { name: 'الأيض والطاقة', minutes: 40 },
      { name: 'الفيتامينات', minutes: 30 },
    ] },
  ],
});

const topics = await db.execute({ sql: 'SELECT t.id, t.name FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE s.plan_id = ? ORDER BY s.position ASC, t.position ASC', args: [plan.id] });
const byName = new Map(topics.rows.map((row) => [row.name, row.id]));

// خطة بدأت من 3 أيام: أول موضوعين كانوا مقررين قبل النهارده
for (const name of ['الدم ووظائفه', 'الجهاز العضلي']) {
  await db.execute({ sql: "UPDATE plan_items SET planned_on = date(planned_on, '-3 day') WHERE plan_id = ? AND topic_id = ?", args: [plan.id, byName.get(name)] });
}
await markDone(db, plan.id, byName.get('الدم ووظائفه'), cairo(-3));
await markDone(db, plan.id, byName.get('الإنزيمات'), cairo(0));

const shareToken = 'd'.repeat(64).replace(/d/g, () => 'abcdef0123456789'[Math.floor(Math.random() * 16)]);
await db.execute({ sql: 'UPDATE plans SET share_token = ? WHERE id = ?', args: [shareToken, plan.id] });

console.log(`اتعمل حساب تجريبي: ${email} / khutta-demo-2026`);
console.log(`الخطة: ${plan.id} — لينك المشاركة: /s/${shareToken}`);
db.close();
