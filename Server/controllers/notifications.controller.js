const { getDb } = require('../db/db');
const { notFound, toId, pageParams } = require('../utils/http');
const { publicUser } = require('../utils/serialize');

async function listNotifications(req) {
  const db = getDb();
  const me = req.user.id;
  const { limit, cursor } = pageParams(req.query, 20);

  let sql = `
    SELECT n.*,
      u.id AS u_id, u.username AS u_username, u.display_name AS u_display_name, u.avatar_url AS u_avatar_url, u.role AS u_role,
      p.text AS p_text, p.title AS p_title, p.post_type AS p_post_type,
      c.text AS c_text,
      t.name AS cm_tag_name
    FROM notifications n
    LEFT JOIN users u ON u.id = n.actor_id
    LEFT JOIN posts p ON p.id = n.post_id
    LEFT JOIN post_comments c ON c.id = n.comment_id
    LEFT JOIN communities cm ON cm.id = n.community_id
    LEFT JOIN tags t ON t.id = cm.tag_id
    WHERE n.user_id = ?
  `;
  const args = [me];
  if (cursor) { sql += ' AND n.id < ?'; args.push(cursor); }
  sql += ' ORDER BY n.id DESC LIMIT ?';
  args.push(limit + 1);

  const rows = await db.all(sql, args);
  const hasMore = rows.length > limit;
  const slice = rows.slice(0, limit);

  const items = slice.map(r => ({
    id: r.id,
    type: r.type,
    actor: r.u_id ? publicUser(r, 'u_') : null,
    post_id: r.post_id,
    comment_id: r.comment_id,
    community_id: r.community_id,
    payload: r.payload ? JSON.parse(r.payload) : {},
    read_at: r.read_at,
    created_at: r.created_at,
    preview: {
      post_title: r.p_title || null,
      post_text: r.p_text ? r.p_text.slice(0, 120) : null,
      post_type: r.p_post_type || null,
      comment_text: r.c_text ? r.c_text.slice(0, 120) : null,
      community_name: r.cm_tag_name || null,
    },
  }));

  const { unread } = await db.get(
    'SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND read_at IS NULL',
    [me]
  );

  return { items, next_cursor: hasMore ? items[items.length - 1].id : null, unread_count: unread };
}

async function markRead(req) {
  const db = getDb();
  const me = req.user.id;
  const id = toId(req.params.id);
  const n = await db.get('SELECT user_id FROM notifications WHERE id = ?', [id]);
  if (!n) throw notFound('Уведомление не найдено');
  if (n.user_id !== me) throw notFound('Уведомление не найдено');
  await db.run(
    "UPDATE notifications SET read_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND read_at IS NULL",
    [id]
  );
  return { notification_id: id, read: true };
}

async function markAllRead(req) {
  const db = getDb();
  const { changes } = await db.run(
    "UPDATE notifications SET read_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND read_at IS NULL",
    [req.user.id]
  );
  return { marked: changes };
}

async function unreadCount(req) {
  const db = getDb();
  const { n } = await db.get(
    'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL',
    [req.user.id]
  );
  return { unread: n };
}

module.exports = { listNotifications, markRead, markAllRead, unreadCount };