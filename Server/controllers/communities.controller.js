const { getDb, tx } = require('../db/db');
const { badRequest, forbidden, notFound, toId, pageParams } = require('../utils/http');
const { publicUser } = require('../utils/serialize');

const COMMUNITY_SELECT = `
  SELECT c.*, t.name AS tag_name,
    (SELECT COUNT(*) FROM community_subscriptions cs WHERE cs.community_id = c.id) AS subscribers_count,
    (SELECT COUNT(*) FROM post_tags pt WHERE pt.tag_id = c.tag_id) AS posts_count,
    EXISTS(SELECT 1 FROM community_subscriptions cs WHERE cs.community_id = c.id AND cs.user_id = ?) AS is_subscribed,
    COALESCE((SELECT cs.notify_new_posts FROM community_subscriptions cs WHERE cs.community_id = c.id AND cs.user_id = ?), 0) AS notify_new_posts,
    EXISTS(SELECT 1 FROM community_keepers ck WHERE ck.community_id = c.id AND ck.user_id = ?) AS is_keeper
  FROM communities c
  JOIN tags t ON t.id = c.tag_id
`;

function serializeCommunity(row) {
  return {
    id: row.id,
    tag_id: row.tag_id,
    tag_name: row.tag_name,
    description: row.description,
    avatar_url: row.avatar_url,
    rules: row.rules,
    created_at: row.created_at,
    subscribers_count: row.subscribers_count,
    posts_count: row.posts_count,
    is_subscribed: !!row.is_subscribed,
    notify_new_posts: !!row.notify_new_posts,
    is_keeper: !!row.is_keeper,
  };
}

async function loadKeepers(db, communityId) {
  const rows = await db.all(
    `SELECT u.id, u.username, u.display_name, u.avatar_url, u.role, u.karma
     FROM community_keepers ck JOIN users u ON u.id = ck.user_id
     WHERE ck.community_id = ? ORDER BY ck.appointed_at`,
    [communityId]
  );
  return rows.map(r => publicUser(r));
}

async function listCommunities(req) {
  const db = getDb();
  const me = req.user?.id ?? 0;
  const { limit, cursor } = pageParams(req.query, 20);
  const q = String(req.query.q || '').trim();

  let sql = `${COMMUNITY_SELECT} WHERE 1=1`;
  const params = [me, me, me];
  if (q) {
    sql += ' AND (t.name LIKE ? OR c.description LIKE ?)';
    const like = `%${q.replace(/[%_]/g, '')}%`;
    params.push(like, like);
  }
  if (req.query.scope === 'my' && req.user) {
    sql += ' AND EXISTS(SELECT 1 FROM community_subscriptions cs WHERE cs.community_id = c.id AND cs.user_id = ?)';
    params.push(me);
  }
  if (cursor) { sql += ' AND c.id < ?'; params.push(cursor); }
  sql += ' ORDER BY c.id DESC LIMIT ?';
  params.push(limit + 1);

  const rows = await db.all(sql, params);
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit).map(serializeCommunity);
  return { items, next_cursor: hasMore ? items[items.length - 1].id : null };
}

async function getCommunity(req) {
  const db = getDb();
  const me = req.user?.id ?? 0;
  const id = toId(req.params.id);
  const row = await db.get(`${COMMUNITY_SELECT} WHERE c.id = ?`, [me, me, me, id]);
  if (!row) throw notFound('Сообщество не найдено');
  const keepers = await loadKeepers(db, row.id);
  return { community: { ...serializeCommunity(row), keepers } };
}

async function subscribe(req, res) {
  const db = getDb();
  const me = req.user.id;
  const id = toId(req.params.id);
  const exists = await db.get('SELECT 1 FROM communities WHERE id = ?', [id]);
  if (!exists) throw notFound('Сообщество не найдено');
  await db.run('INSERT OR IGNORE INTO community_subscriptions (user_id, community_id) VALUES (?, ?)', [me, id]);
  return { community_id: id, is_subscribed: true };
}

async function unsubscribe(req) {
  const db = getDb();
  const me = req.user.id;
  const id = toId(req.params.id);
  await db.run('DELETE FROM community_subscriptions WHERE user_id = ? AND community_id = ?', [me, id]);
  return { community_id: id, is_subscribed: false };
}

async function toggleNotify(req) {
  const db = getDb();
  const me = req.user.id;
  const id = toId(req.params.id);
  const row = await db.get(
    'SELECT notify_new_posts FROM community_subscriptions WHERE user_id = ? AND community_id = ?',
    [me, id]
  );
  if (!row) throw badRequest('Сначала подпишитесь на сообщество');
  const next = row.notify_new_posts ? 0 : 1;
  await db.run(
    'UPDATE community_subscriptions SET notify_new_posts = ? WHERE user_id = ? AND community_id = ?',
    [next, me, id]
  );
  return { community_id: id, notify_new_posts: !!next };
}

async function requireKeeper(db, communityId, userId, role) {
  if (role === 'admin' || role === 'mod') return;
  const keeper = await db.get(
    'SELECT 1 FROM community_keepers WHERE community_id = ? AND user_id = ?',
    [communityId, userId]
  );
  if (!keeper) throw forbidden('Только хранитель сообщества или админ');
}

async function updateCommunity(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const exists = await db.get('SELECT 1 FROM communities WHERE id = ?', [id]);
  if (!exists) throw notFound('Сообщество не найдено');
  await requireKeeper(db, id, req.user.id, req.user.role);

  const fields = [], values = [];
  if (typeof req.body?.description === 'string') { fields.push('description = ?'); values.push(req.body.description.slice(0, 1000)); }
  if (typeof req.body?.rules === 'string')       { fields.push('rules = ?');       values.push(req.body.rules.slice(0, 5000)); }
  if (typeof req.body?.avatar_url === 'string')  { fields.push('avatar_url = ?');  values.push(req.body.avatar_url || null); }
  if (!fields.length) throw badRequest('Нет полей для обновления');

  values.push(id);
  await db.run(`UPDATE communities SET ${fields.join(', ')} WHERE id = ?`, values);
  return getCommunity({ params: { id }, user: req.user });
}

async function myCommunities(req) {
  const db = getDb();
  const me = req.user.id;
  const items = await db.all(`
    SELECT c.id, c.tag_id, t.name AS tag_name, c.avatar_url
    FROM communities c JOIN tags t ON t.id = c.tag_id
    WHERE EXISTS(SELECT 1 FROM community_keepers WHERE community_id = c.id AND user_id = ?)
    ORDER BY c.id DESC
  `, [me]);
  return { items };
}

async function listCandidates(req) {
  const db = getDb();
  const status = req.query.status || 'pending';
  const items = await db.all(`
    SELECT cc.*, t.name AS tag_name
    FROM community_candidates cc JOIN tags t ON t.id = cc.tag_id
    WHERE cc.status = ? ORDER BY cc.detected_at DESC LIMIT 100
  `, [status]);
  return { items };
}

async function approveCandidate(req, res) {
  const candidateId = toId(req.params.id);

  const result = await tx(async (db) => {
    const cand = await db.get('SELECT * FROM community_candidates WHERE id = ?', [candidateId]);
    if (!cand) throw notFound('Кандидат не найден');
    if (cand.status !== 'pending') throw badRequest('Кандидат уже обработан');

    const desc   = typeof req.body?.description === 'string' ? req.body.description.slice(0, 1000) : '';
    const rules  = typeof req.body?.rules === 'string'       ? req.body.rules.slice(0, 5000)       : '';
    const avatar = typeof req.body?.avatar_url === 'string'  ? req.body.avatar_url                 : null;

    const communityResult = await db.run(
      'INSERT INTO communities (tag_id, description, rules, avatar_url) VALUES (?, ?, ?, ?)',
      [cand.tag_id, desc, rules, avatar]
    );
    const communityId = communityResult.lastID;

    let keeperIds = Array.isArray(req.body?.keeper_ids)
      ? req.body.keeper_ids.map(n => Number(n)).filter(Number.isInteger)
      : null;

    if (!keeperIds) {
      const rows = await db.all(`
        SELECT author_id, COUNT(*) AS cnt FROM (
          SELECT p.author_id FROM post_tags pt
            JOIN posts p ON p.id = pt.post_id
          WHERE pt.tag_id = ? AND p.is_hidden = 0
            AND p.created_at >= datetime('now', '-30 days')
          UNION ALL
          SELECT c.author_id FROM post_tags pt
            JOIN posts p ON p.id = pt.post_id
            JOIN post_comments c ON c.post_id = p.id
          WHERE pt.tag_id = ? AND c.is_hidden = 0
            AND c.created_at >= datetime('now', '-30 days')
        ) GROUP BY author_id ORDER BY cnt DESC LIMIT 3
      `, [cand.tag_id, cand.tag_id]);
      keeperIds = rows.map(r => r.author_id);
    }

    for (const uid of keeperIds) {
      await db.run(
        'INSERT OR IGNORE INTO community_keepers (community_id, user_id, appointed_by) VALUES (?, ?, ?)',
        [communityId, uid, req.user.id]
      );
    }

    await db.run(
      "UPDATE community_candidates SET status = 'approved', decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
      [req.user.id, candidateId]
    );
    return { community_id: communityId };
  });

  res.status(201);
  return getCommunity({ params: { id: result.community_id }, user: req.user });
}

async function rejectCandidate(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const cand = await db.get('SELECT status FROM community_candidates WHERE id = ?', [id]);
  if (!cand) throw notFound('Кандидат не найден');
  if (cand.status !== 'pending') throw badRequest('Кандидат уже обработан');
  await db.run(
    "UPDATE community_candidates SET status = 'rejected', decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
    [req.user.id, id]
  );
  return { rejected: true, id };
}

async function setKeepers(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const exists = await db.get('SELECT 1 FROM communities WHERE id = ?', [id]);
  if (!exists) throw notFound('Сообщество не найдено');

  const ids = Array.isArray(req.body?.keeper_ids)
    ? req.body.keeper_ids.map(Number).filter(Number.isInteger)
    : [];

  await tx(async (db) => {
    await db.run('DELETE FROM community_keepers WHERE community_id = ?', [id]);
    for (const uid of ids) {
      await db.run(
        'INSERT OR IGNORE INTO community_keepers (community_id, user_id, appointed_by) VALUES (?, ?, ?)',
        [id, uid, req.user.id]
      );
    }
  });

  return getCommunity({ params: { id }, user: req.user });
}

async function togglePinPost(req) {
  const db = getDb();
  const communityId = toId(req.params.id);
  const postId = toId(req.params.postId);

  await requireKeeper(db, communityId, req.user.id, req.user.role);

  const tag = await db.get('SELECT tag_id FROM communities WHERE id = ?', [communityId]);
  if (!tag) throw notFound('Сообщество не найдено');

  const row = await db.get('SELECT is_pinned FROM post_tags WHERE post_id = ? AND tag_id = ?', [postId, tag.tag_id]);
  if (!row) throw badRequest('Пост не принадлежит этому сообществу');

  const next = row.is_pinned ? 0 : 1;
  await db.run('UPDATE post_tags SET is_pinned = ? WHERE post_id = ? AND tag_id = ?', [next, postId, tag.tag_id]);
  
  return { post_id: postId, is_pinned: !!next };
}

async function inviteKeeper(req, res) {
  const db = getDb();
  const communityId = toId(req.params.id);
  const { username } = req.body;

  if (!username) throw badRequest('Укажите никнейм');

  await requireKeeper(db, communityId, req.user.id, req.user.role);

  const target = await db.get('SELECT id FROM users WHERE username = ?', [username]);
  if (!target) throw notFound('Пользователь не найден');

  await db.run(
    'INSERT OR IGNORE INTO community_keepers (community_id, user_id, appointed_by) VALUES (?, ?, ?)', 
    [communityId, target.id, req.user.id]
  );
  
  res.status(201);
  return { ok: true, message: 'Модератор успешно добавлен' };
}

async function removeKeeper(req) {
  const db = getDb();
  const communityId = toId(req.params.id);
  const userId = toId(req.params.userId);

  await requireKeeper(db, communityId, req.user.id, req.user.role);

  await db.run('DELETE FROM community_keepers WHERE community_id = ? AND user_id = ?', [communityId, userId]);
  return { ok: true };
}

async function getCommunityReports(req) {
  const db = getDb();
  const communityId = toId(req.params.id);
  
  await requireKeeper(db, communityId, req.user.id, req.user.role);

  const rows = await db.all(`
    SELECT r.*, u.username AS ru_username, u.display_name AS ru_display_name
    FROM reports r
    JOIN users u ON u.id = r.reporter_id
    WHERE r.status = 'pending' AND (
      (r.target_type = 'post' AND r.target_id IN (
        SELECT post_id FROM post_tags pt 
        JOIN communities c ON c.tag_id = pt.tag_id 
        WHERE c.id = ?
      ))
      OR
      (r.target_type = 'comment' AND r.target_id IN (
        SELECT id FROM post_comments WHERE post_id IN (
          SELECT post_id FROM post_tags pt 
          JOIN communities c ON c.tag_id = pt.tag_id 
          WHERE c.id = ?
        )
      ))
    )
    ORDER BY r.id DESC
  `, [communityId, communityId]);

  return { items: rows };
}

module.exports = {
  listCommunities, getCommunity, subscribe, unsubscribe, toggleNotify,
  updateCommunity, myCommunities, listCandidates, approveCandidate, rejectCandidate, setKeepers,
  togglePinPost, inviteKeeper, removeKeeper, getCommunityReports
};