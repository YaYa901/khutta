const MIGRATIONS = [
  {
    version: '001-core',
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`,
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        public_id TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)`,
      `CREATE TABLE IF NOT EXISTS plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        exam_date TEXT NOT NULL,
        daily_minutes INTEGER NOT NULL CHECK (daily_minutes BETWEEN 15 AND 720),
        share_token TEXT UNIQUE,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS plans_user ON plans(user_id, created_at)`,
      `CREATE TABLE IF NOT EXISTS subjects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        weight INTEGER NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 5),
        position INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS subjects_plan ON subjects(plan_id, position)`,
      `CREATE TABLE IF NOT EXISTS topics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        minutes INTEGER NOT NULL CHECK (minutes BETWEEN 10 AND 600),
        position INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS topics_subject ON topics(subject_id, position)`,
      `CREATE TABLE IF NOT EXISTS done_topics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        done_on TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS done_topics_plan ON done_topics(plan_id, done_on)`,
      `CREATE TABLE IF NOT EXISTS plan_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        planned_on TEXT NOT NULL,
        UNIQUE (plan_id, topic_id)
      )`,
      `CREATE INDEX IF NOT EXISTS plan_items_plan ON plan_items(plan_id, planned_on)`,
    ],
  },
];

export async function migrate(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`);
  const applied = await db.execute('SELECT version FROM schema_migrations');
  const done = new Set(applied.rows.map((row) => row.version));
  for (const migration of MIGRATIONS) {
    if (done.has(migration.version)) continue;
    for (const statement of migration.statements) await db.execute(statement);
    await db.execute({ sql: 'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', args: [migration.version, new Date().toISOString()] });
  }
}
