const { getDb } = require('../db/db');

const THRESHOLD_AUTHORS = 20;
const WINDOW_DAYS = 30;

// Проверяет один тег: если набрал порог и ещё нет сообщества/кандидата — создаёт кандидата
async function checkCrystallization(tagId) {
  const db = getDb();
  const existing = await db.get('SELECT id FROM communities WHERE tag_id = ?', [tagId]);
  if (existing) return null;

  const pending = await db.get(
    "SELECT id FROM community_candidates WHERE tag_id = ? AND status = 'pending'",
    [tagId]
  );
  if (pending) return null;

  const { n } = await db.get(
    `SELECT COUNT(DISTINCT author_id) AS n FROM (
       SELECT p.author_id FROM post_tags pt JOIN posts p ON p.id = pt.post_id
       WHERE pt.tag_id = ? AND p.is_hidden = 0
         AND p.created_at >= datetime('now', '-${WINDOW_DAYS} days')
       UNION
       SELECT c.author_id FROM post_tags pt
         JOIN posts p ON p.id = pt.post_id
         JOIN post_comments c ON c.post_id = p.id
       WHERE pt.tag_id = ? AND c.is_hidden = 0
         AND c.created_at >= datetime('now', '-${WINDOW_DAYS} days')
     )`,
    [tagId, tagId]
  );

  if (n < THRESHOLD_AUTHORS) return null;

  const result = await db.run(
    'INSERT INTO community_candidates (tag_id, unique_authors_count) VALUES (?, ?)',
    [tagId, n]
  );
  const tag = await db.get('SELECT name FROM tags WHERE id = ?', [tagId]);

  return {
    candidate_id: result.lastID,
    tag_id: tagId,
    tag_name: tag.name,
    unique_authors_count: n,
    message: `Тег #${tag.name} готов стать сообществом`,
  };
}

async function checkAllTags() {
  const db = getDb();
  const tags = await db.all(`
    SELECT t.id FROM tags t
    LEFT JOIN communities c ON c.tag_id = t.id
    LEFT JOIN community_candidates cc ON cc.tag_id = t.id AND cc.status = 'pending'
    WHERE c.id IS NULL AND cc.id IS NULL
  `);
  const created = [];
  for (const t of tags) {
    const res = await checkCrystallization(t.id);
    if (res) created.push(res);
  }
  return created;
}

module.exports = { checkCrystallization, checkAllTags, THRESHOLD_AUTHORS, WINDOW_DAYS };