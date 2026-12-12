const { getDb } = require('../db/db');
const { publicUser } = require('../utils/serialize');

const escapeLike = (s) => s.replace(/[%_]/g, '');

async function search(req) {
  const db = getDb();
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return { query: q, items: [] };

  const sort = req.query.sort === 'chrono' ? 'chrono' : 'relevance';
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const me = req.user?.id ?? 0;
  const like = `%${escapeLike(q)}%`;

  const items = [];

  // Посты
  const posts = await db.all(`
    SELECT p.id, p.text, p.title, p.post_type, p.created_at, p.likes_count, p.comments_count,
           u.id AS a_id, u.username AS a_username, u.display_name AS a_display_name, u.avatar_url AS a_avatar_url, u.role AS a_role
    FROM posts p JOIN users u ON u.id = p.author_id
    WHERE p.is_hidden = 0 AND p.repost_of_id IS NULL
      AND (p.text LIKE ? OR p.title LIKE ?)
    ORDER BY ${sort === 'chrono' ? 'p.id DESC' : '(p.likes_count + p.comments_count) DESC, p.id DESC'}
    LIMIT ?
  `, [like, like, limit]);

  for (const p of posts) {
    items.push({
      kind: 'post',
      id: p.id,
      title: p.title || null,
      snippet: (p.text || '').slice(0, 180),
      post_type: p.post_type,
      created_at: p.created_at,
      likes_count: p.likes_count,
      comments_count: p.comments_count,
      author: publicUser(p, 'a_'),
    });
  }

  // Комментарии
  const comments = await db.all(`
    SELECT c.id, c.post_id, c.text, c.created_at, c.likes_count,
           u.id AS a_id, u.username AS a_username, u.display_name AS a_display_name, u.avatar_url AS a_avatar_url, u.role AS a_role
    FROM post_comments c JOIN users u ON u.id = c.author_id
    WHERE c.is_hidden = 0 AND c.text LIKE ?
    ORDER BY ${sort === 'chrono' ? 'c.id DESC' : 'c.likes_count DESC, c.id DESC'}
    LIMIT ?
  `, [like, limit]);

  for (const c of comments) {
    items.push({
      kind: 'comment',
      id: c.id,
      post_id: c.post_id,
      snippet: c.text.slice(0, 180),
      created_at: c.created_at,
      likes_count: c.likes_count,
      author: publicUser(c, 'a_'),
    });
  }

  // Сообщества
  const communities = await db.all(`
    SELECT c.id, c.description, c.avatar_url, t.name AS tag_name
    FROM communities c JOIN tags t ON t.id = c.tag_id
    WHERE t.name LIKE ? OR c.description LIKE ?
    LIMIT ?
  `, [like, like, limit]);

  for (const c of communities) {
    items.push({
      kind: 'community',
      id: c.id,
      name: c.tag_name,
      description: c.description.slice(0, 180),
      avatar_url: c.avatar_url,
    });
  }

  // Пользователи
  const users = await db.all(`
    SELECT id, username, display_name, avatar_url, role, bio
    FROM users WHERE username LIKE ? OR display_name LIKE ? OR bio LIKE ?
    LIMIT ?
  `, [like, like, like, limit]);

  for (const u of users) {
    items.push({
      kind: 'user',
      id: u.id,
      author: publicUser(u),
      snippet: (u.bio || '').slice(0, 180),
    });
  }

  return { query: q, sort, items };
}

module.exports = { search };