const bcrypt = require('bcryptjs');
const { getDb, tx } = require('../db/db');
const { badRequest, notFound, toId } = require('../utils/http');
const { publicUser } = require('../utils/serialize');

async function listUsers(req) {
  const db = getDb();
  const rows = await db.all(`
    SELECT u.*, 
      EXISTS(SELECT 1 FROM global_bans WHERE user_id = u.id) AS is_banned
    FROM users u ORDER BY u.created_at DESC LIMIT 100
  `);
  return { items: rows.map(r => ({ ...publicUser(r), is_banned: !!r.is_banned, email: r.email })) };
}

async function setRole(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const { role } = req.body || {};
  if (!['admin', 'mod', 'user'].includes(role)) throw badRequest('Неверная роль');
  await db.run('UPDATE users SET role = ? WHERE id = ?', [role, id]);
  return { user_id: id, role };
}

async function deleteUser(req) {
  const db = getDb();
  const id = toId(req.params.id);
  if (id === req.user.id) throw badRequest('Нельзя удалить себя');
  const { changes } = await db.run('DELETE FROM users WHERE id = ?', [id]);
  if (!changes) throw notFound('Пользователь не найден');
  return { deleted: true, user_id: id };
}

async function listCommunitiesAdmin(req) {
  const db = getDb();
  const rows = await db.all(`
    SELECT c.*, t.name AS tag_name,
      (SELECT COUNT(*) FROM community_subscriptions cs WHERE cs.community_id = c.id) AS subscribers_count,
      (SELECT COUNT(*) FROM post_tags pt WHERE pt.tag_id = c.tag_id) AS posts_count
    FROM communities c JOIN tags t ON t.id = c.tag_id
    ORDER BY c.created_at DESC
  `);
  return { items: rows };
}

async function disbandCommunity(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const comm = await db.get('SELECT tag_id FROM communities WHERE id = ?', [id]);
  if (!comm) throw notFound('Сообщество не найдено');
  
  await tx(async (db) => {
    // Удаляем сообщество и его подписки/хранителей. Посты остаются, но теряют связь с сообществом.
    await db.run('DELETE FROM communities WHERE id = ?', [id]);
    await db.run('DELETE FROM community_candidates WHERE tag_id = ?', [comm.tag_id]);
    // Опционально: удалить сам тег, если он больше не нужен? Оставим тег как обычную метку.
  });
  return { disbanded: true };
}

async function getModStats(req) {
  const db = getDb();
  const rows = await db.all(`
    SELECT u.id, u.username, u.display_name, c.id AS community_id, t.name AS tag_name,
      (
        (SELECT COUNT(*) FROM posts WHERE hidden_by = u.id) + 
        (SELECT COUNT(*) FROM post_comments WHERE hidden_by = u.id)
      ) AS deletions,
      (SELECT COUNT(*) FROM report_appeals ra 
       JOIN reports r ON r.id = ra.report_id 
       WHERE r.resolved_by = u.id) AS disputes,
      (SELECT COUNT(*) FROM report_appeals ra 
       JOIN reports r ON r.id = ra.report_id 
       WHERE r.resolved_by = u.id AND ra.status = 'rejected') AS disputes_upheld
    FROM users u
    JOIN community_keepers ck ON ck.user_id = u.id
    JOIN communities c ON c.id = ck.community_id
    JOIN tags t ON t.id = c.tag_id
  `);

  const items = rows.map(r => {
    const totalResolved = (r.disputes_upheld || 0); 
    // Если оспорили N раз, и отклонено оспаривание — значит решение модера было верным
    const ratio = r.disputes > 0 ? Math.round((totalResolved / r.disputes) * 100) : 100;
    return { ...r, approve_ratio: ratio };
  });

  return { items };
}

async function createUser(req, res) {
  const db = getDb();
  const { username, email, password, display_name, role } = req.body || {};

  if (!username || !email || !password) throw badRequest('Заполните все обязательные поля');
  if (!['admin', 'mod', 'user'].includes(role)) throw badRequest('Неверная роль');

  const exists = await db.get('SELECT 1 FROM users WHERE username = ? OR email = ?', [username, email]);
  if (exists) throw conflict('Логин или email уже заняты');

  const hash = bcrypt.hashSync(password, 10);
  const name = display_name || username;

  const result = await db.run(
    'INSERT INTO users (username, email, password_hash, display_name, role) VALUES (?, ?, ?, ?, ?)',
    [username, email, hash, name, role]
  );

  res.status(201);
  return { user_id: result.lastID };
}


module.exports = { listUsers, setRole, deleteUser, listCommunitiesAdmin, disbandCommunity, getModStats, createUser };