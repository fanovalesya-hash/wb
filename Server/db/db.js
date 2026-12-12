const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const { config } = require('../config');

let db;

const SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  display_name  TEXT    NOT NULL,
  bio           TEXT    NOT NULL DEFAULT '',
  avatar_url    TEXT,
  role          TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'mod', 'user')),
  karma         INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS posts (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text             TEXT    NOT NULL DEFAULT '',
  images           TEXT    NOT NULL DEFAULT '[]',
  reply_to_post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  repost_of_id     INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  likes_count      INTEGER NOT NULL DEFAULT 0,
  reposts_count    INTEGER NOT NULL DEFAULT 0,
  comments_count   INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_posts_repost ON posts(author_id, repost_of_id) WHERE repost_of_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS post_comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id  INTEGER REFERENCES post_comments(id) ON DELETE CASCADE,
  text       TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON post_comments(post_id, id);

CREATE TABLE IF NOT EXISTS post_likes (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX IF NOT EXISTS idx_likes_post ON post_likes(post_id);

CREATE TABLE IF NOT EXISTS follows (
  follower_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id);

CREATE TABLE IF NOT EXISTS conversations (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_message_id INTEGER,
  last_message_at TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_a_id, user_b_id),
  CHECK (user_a_id < user_b_id)
);
CREATE INDEX IF NOT EXISTS idx_conv_a ON conversations(user_a_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_conv_b ON conversations(user_b_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text            TEXT    NOT NULL,
  read_at         TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id);
CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(recipient_id, conversation_id) WHERE read_at IS NULL;

-- ===== НОВЫЕ ТАБЛИЦЫ =====

CREATE TABLE IF NOT EXISTS tags (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS communities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  tag_id      INTEGER NOT NULL UNIQUE REFERENCES tags(id) ON DELETE CASCADE,
  description TEXT    NOT NULL DEFAULT '',
  avatar_url  TEXT,
  rules       TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS community_candidates (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  tag_id               INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  unique_authors_count INTEGER NOT NULL,
  detected_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  status               TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by           INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decided_at           TEXT
);
CREATE INDEX IF NOT EXISTS idx_candidates_status ON community_candidates(status);

CREATE TABLE IF NOT EXISTS community_keepers (
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  appointed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  appointed_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (community_id, user_id)
);

CREATE TABLE IF NOT EXISTS community_subscriptions (
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  community_id     INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  notify_new_posts INTEGER NOT NULL DEFAULT 0 CHECK (notify_new_posts IN (0, 1)),
  created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, community_id)
);

CREATE TABLE IF NOT EXISTS author_subscriptions (
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (follower_id, author_id),
  CHECK (follower_id <> author_id)
);

CREATE TABLE IF NOT EXISTS post_tags (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_post_tags_tag ON post_tags(tag_id);

CREATE TABLE IF NOT EXISTS comment_likes (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  comment_id INTEGER NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, comment_id)
);
CREATE INDEX IF NOT EXISTS idx_comment_likes_comment ON comment_likes(comment_id);

CREATE TABLE IF NOT EXISTS tag_reputation (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tag_id     INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  score      INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, tag_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type     TEXT    NOT NULL CHECK (target_type IN ('post', 'comment', 'user', 'community')),
  target_id       INTEGER NOT NULL,
  reason          TEXT    NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'rejected')),
  resolved_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  resolved_at     TEXT,
  resolution_note TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_target ON reports(target_type, target_id);

CREATE TABLE IF NOT EXISTS appeals (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type     TEXT    NOT NULL CHECK (target_type IN ('post_ban', 'user_ban')),
  target_id       INTEGER NOT NULL,
  text            TEXT    NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'rejected')),
  resolved_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  resolved_at     TEXT,
  resolution_note TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_appeals_status ON appeals(status);

CREATE TABLE IF NOT EXISTS global_bans (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  banned_by  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason     TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS community_bans (
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  banned_by    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason       TEXT    NOT NULL DEFAULT '',
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (community_id, user_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type         TEXT    NOT NULL CHECK (type IN ('comment', 'like', 'repost', 'new_post', 'system')),
  actor_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
  post_id      INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  comment_id   INTEGER REFERENCES post_comments(id) ON DELETE CASCADE,
  community_id INTEGER REFERENCES communities(id) ON DELETE CASCADE,
  payload      TEXT    NOT NULL DEFAULT '{}',
  read_at      TEXT,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, id DESC);
CREATE TABLE IF NOT EXISTS report_appeals (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id       INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text            TEXT    NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'rejected')),
  resolved_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- Дефолтные настройки
INSERT OR IGNORE INTO site_settings (key, value) VALUES ('crystallization_threshold', '20');
INSERT OR IGNORE INTO site_settings (key, value) VALUES ('post_max_length', '40000');
INSERT OR IGNORE INTO site_settings (key, value) VALUES ('note_max_length', '400');

CREATE TABLE IF NOT EXISTS system_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT    NOT NULL DEFAULT 'info',
  text       TEXT    NOT NULL,
  read_at    TEXT,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_system_messages_user ON system_messages(user_id, id DESC);
`;



// Идемпотентные ALTER-миграции для уже существующей БД
async function migrate(database) {
  const cols = async (table) => (await database.all(`PRAGMA table_info(${table})`)).map(c => c.name);

  const postsCols = await cols('posts');
  if (!postsCols.includes('title'))        await database.exec(`ALTER TABLE posts ADD COLUMN title TEXT`);
  if (!postsCols.includes('post_type'))    await database.exec(`ALTER TABLE posts ADD COLUMN post_type TEXT NOT NULL DEFAULT 'note'`);
  if (!postsCols.includes('is_hidden'))    await database.exec(`ALTER TABLE posts ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0`);
  if (!postsCols.includes('hidden_reason'))await database.exec(`ALTER TABLE posts ADD COLUMN hidden_reason TEXT`);
  if (!postsCols.includes('hidden_by')) await database.exec(`ALTER TABLE posts ADD COLUMN hidden_by INTEGER REFERENCES users(id) ON DELETE SET NULL`);

  const commentCols = await cols('post_comments');
  if (!commentCols.includes('is_solution'))     await database.exec(`ALTER TABLE post_comments ADD COLUMN is_solution INTEGER NOT NULL DEFAULT 0`);
  if (!commentCols.includes('quote_comment_id'))await database.exec(`ALTER TABLE post_comments ADD COLUMN quote_comment_id INTEGER REFERENCES post_comments(id) ON DELETE SET NULL`);
  if (!commentCols.includes('is_hidden'))       await database.exec(`ALTER TABLE post_comments ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0`);
  if (!commentCols.includes('hidden_reason'))   await database.exec(`ALTER TABLE post_comments ADD COLUMN hidden_reason TEXT`);
  if (!commentCols.includes('likes_count'))     await database.exec(`ALTER TABLE post_comments ADD COLUMN likes_count INTEGER NOT NULL DEFAULT 0`);
  if (!commentCols.includes('hidden_by')) await database.exec(`ALTER TABLE post_comments ADD COLUMN hidden_by INTEGER REFERENCES users(id) ON DELETE SET NULL`);

  const postTagsCols = await cols('post_tags');
  if (!postTagsCols.includes('is_pinned')) await database.exec(`ALTER TABLE post_tags ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0`);

  
}

const initDb = async () => {
  if (!db) {
    db = await open({ filename: config.dbFile, driver: sqlite3.Database });
    await db.exec('PRAGMA journal_mode = WAL;');
    await db.exec('PRAGMA foreign_keys = ON;');
    // Разовая зачистка форумных таблиц
    await db.exec(`
      DROP TABLE IF EXISTS topic_replies;
      DROP TABLE IF EXISTS topics;
      DROP TABLE IF EXISTS categories;
    `);
    await db.exec(SCHEMA);
    await migrate(db);
  }
  return db;
};

const getDb = () => db;

const tx = async (fn) => {
  const database = getDb();
  await database.run('BEGIN');
  try {
    const result = await fn(database);
    await database.run('COMMIT');
    return result;
  } catch (err) {
    await database.run('ROLLBACK');
    throw err;
  }
};

module.exports = { initDb, getDb, tx };