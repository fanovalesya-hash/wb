const { getDb, tx } = require('../db/db');
const { badRequest, forbidden, notFound, toId, requireText } = require('../utils/http');
const { publicUser } = require('../utils/serialize');
const { notify, systemMessage } = require('../utils/notify');

async function isKeeperOfCommunityOfPost(db, userId, postId) {
  const row = await db.get(`
    SELECT 1 FROM post_tags pt
    JOIN communities c ON c.tag_id = pt.tag_id
    JOIN community_keepers ck ON ck.community_id = c.id
    WHERE pt.post_id = ? AND ck.user_id = ? LIMIT 1`, [postId, userId]);
  return !!row;
}
async function isKeeperOfCommunityOfComment(db, userId, commentId) {
  const row = await db.get(`
    SELECT 1 FROM post_comments pc
    JOIN post_tags pt ON pt.post_id = pc.post_id
    JOIN communities c ON c.tag_id = pt.tag_id
    JOIN community_keepers ck ON ck.community_id = c.id
    WHERE pc.id = ? AND ck.user_id = ? LIMIT 1`, [commentId, userId]);
  return !!row;
}
async function isKeeperOfCommunity(db, userId, communityId) {
  const row = await db.get(
    'SELECT 1 FROM community_keepers WHERE community_id = ? AND user_id = ?',
    [communityId, userId]);
  return !!row;
}
async function canModeratePost(db, user, postId) {
  if (user.role === 'admin' || user.role === 'mod') return true;
  return isKeeperOfCommunityOfPost(db, user.id, postId);
}
async function canModerateComment(db, user, commentId) {
  if (user.role === 'admin' || user.role === 'mod') return true;
  return isKeeperOfCommunityOfComment(db, user.id, commentId);
}

async function createReport(req, res) {
  const db = getDb();
  const targetType = String(req.body?.target_type || '');
  if (!['post', 'comment', 'user', 'community'].includes(targetType)) throw badRequest('target_type: post|comment|user|community');
  const targetId = toId(req.body?.target_id, 'target_id');
  const reason = requireText(req.body?.reason, 'Причина', 1000, 5);

  const table = { post: 'posts', comment: 'post_comments', user: 'users', community: 'communities' }[targetType];
  const exists = await db.get(`SELECT 1 FROM ${table} WHERE id = ?`, [targetId]);
  if (!exists) throw notFound('Цель жалобы не найдена');

  const r = await db.run(
    'INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?, ?, ?, ?)',
    [req.user.id, targetType, targetId, reason]);
  
  // Системное уведомление автору жалобы
  await systemMessage(db, req.user.id, `Вы подали жалобу на ${targetType} #${targetId}. Она будет рассмотрена модераторами.`, 'report_created');
  
  res.status(201);
  return { report_id: r.lastID };
}

async function canSeeReport(db, user, report) {
  if (user.role === 'admin' || user.role === 'mod') return true;
  if (report.target_type === 'community') return isKeeperOfCommunity(db, user.id, report.target_id);
  if (report.target_type === 'post') return isKeeperOfCommunityOfPost(db, user.id, report.target_id);
  if (report.target_type === 'comment') return isKeeperOfCommunityOfComment(db, user.id, report.target_id);
  return false;
}

async function listReports(req) {
  const db = getDb();
  const status = req.query.status || 'pending';
  const rows = await db.all(`
    SELECT r.*, u.id AS ru_id, u.username AS ru_username, u.display_name AS ru_display_name, u.avatar_url AS ru_avatar_url, u.role AS ru_role
    FROM reports r JOIN users u ON u.id = r.reporter_id
    WHERE r.status = ? ORDER BY r.id DESC LIMIT 100`, [status]);
  const items = [];
  for (const r of rows) if (await canSeeReport(db, req.user, r)) items.push({
    id: r.id, reporter: publicUser(r, 'ru_'),
    target_type: r.target_type, target_id: r.target_id,
    reason: r.reason, status: r.status, created_at: r.created_at,
  });
  return { items };
}

async function resolveReport(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const r = await db.get('SELECT * FROM reports WHERE id = ?', [id]);
  if (!r) throw notFound('Жалоба не найдена');
  if (!(await canSeeReport(db, req.user, r))) throw forbidden('Нет доступа');
  if (r.status !== 'pending') throw badRequest('Уже обработана');
  
  const status = req.body?.status === 'rejected' ? 'rejected' : 'resolved';
  const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 1000) : null;
  
  await tx(async (db) => {
    await db.run(
      "UPDATE reports SET status = ?, resolved_by = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), resolution_note = ? WHERE id = ?",
      [status, req.user.id, note, id]);
      
    // Системное уведомление автору жалобы
    const msg = status === 'resolved' 
      ? `Ваша жалоба на ${r.target_type} #${r.target_id} была одобрена. Модератор принял меры.`
      : `Ваша жалоба на ${r.target_type} #${r.target_id} была отклонена. Причина: ${note || 'нарушений не найдено'}.`;
    await systemMessage(db, r.reporter_id, msg, `report_${status}`);
  });
  
  return { report_id: id, status };
}

async function hidePost(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const p = await db.get('SELECT id, author_id FROM posts WHERE id = ?', [id]);
  if (!p) throw notFound('Пост не найден');
  if (!(await canModeratePost(db, req.user, id))) throw forbidden('Нет прав');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : '';
  await tx(async (db) => {
    await db.run('UPDATE posts SET is_hidden = 1, hidden_reason = ? WHERE id = ?', [reason, id]);
    if (p.author_id !== req.user.id) {
      await notify(db, { userId: p.author_id, type: 'system', actorId: req.user.id, postId: id, payload: { reason } });
      await systemMessage(db, p.author_id, `Ваш пост #${id} скрыт модератором. Причина: ${reason || 'не указана'}. Вы можете подать апелляцию.`, 'post_hidden');
    }
  });
  return { post_id: id, is_hidden: true };
}

async function unhidePost(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const p = await db.get('SELECT id, author_id FROM posts WHERE id = ?', [id]);
  if (!p) throw notFound('Пост не найден');
  if (!(await canModeratePost(db, req.user, id))) throw forbidden('Нет прав');
  await tx(async (db) => {
    await db.run('UPDATE posts SET is_hidden = 0, hidden_reason = NULL WHERE id = ?', [id]);
    if (p.author_id !== req.user.id) await systemMessage(db, p.author_id, `Пост #${id} снова доступен.`, 'post_unhidden');
  });
  return { post_id: id, is_hidden: false };
}

async function hideComment(req) {
  const db = getDb();
  const id = toId(req.params.commentId);
  const c = await db.get('SELECT id, author_id FROM post_comments WHERE id = ?', [id]);
  if (!c) throw notFound('Комментарий не найден');
  if (!(await canModerateComment(db, req.user, id))) throw forbidden('Нет прав');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : '';
  await tx(async (db) => {
    await db.run('UPDATE post_comments SET is_hidden = 1, hidden_reason = ? WHERE id = ?', [reason, id]);
    if (c.author_id !== req.user.id) await systemMessage(db, c.author_id, `Ваш комментарий #${id} скрыт. Причина: ${reason || 'не указана'}.`, 'comment_hidden');
  });
  return { comment_id: id, is_hidden: true };
}

async function unhideComment(req) {
  const db = getDb();
  const id = toId(req.params.commentId);
  const c = await db.get('SELECT id, author_id FROM post_comments WHERE id = ?', [id]);
  if (!c) throw notFound('Комментарий не найден');
  if (!(await canModerateComment(db, req.user, id))) throw forbidden('Нет прав');
  await tx(async (db) => {
    await db.run('UPDATE post_comments SET is_hidden = 0, hidden_reason = NULL WHERE id = ?', [id]);
    if (c.author_id !== req.user.id) await systemMessage(db, c.author_id, `Комментарий #${id} снова доступен.`, 'comment_unhidden');
  });
  return { comment_id: id, is_hidden: false };
}

async function globalBan(req, res) {
  const db = getDb();
  const userId = toId(req.params.userId);
  if (userId === req.user.id) throw badRequest('Нельзя забанить себя');
  const u = await db.get('SELECT role FROM users WHERE id = ?', [userId]);
  if (!u) throw notFound('Пользователь не найден');
  if (u.role === 'admin') throw forbidden('Нельзя забанить админа');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : '';
  await db.run('INSERT OR REPLACE INTO global_bans (user_id, banned_by, reason) VALUES (?, ?, ?)', [userId, req.user.id, reason]);
  await systemMessage(db, userId, `Вы забанены на платформе. Причина: ${reason || 'не указана'}. Подайте апелляцию через /appeals.`, 'user_banned');
  res.status(201);
  return { user_id: userId, banned: true };
}

async function globalUnban(req) {
  const db = getDb();
  const userId = toId(req.params.userId);
  const ban = await db.get('SELECT 1 FROM global_bans WHERE user_id = ?', [userId]);
  if (!ban) throw notFound('Не забанен');
  await db.run('DELETE FROM global_bans WHERE user_id = ?', [userId]);
  await systemMessage(db, userId, 'Ваш бан снят.', 'user_unbanned');
  return { user_id: userId, banned: false };
}

async function listGlobalBans() {
  const db = getDb();
  const rows = await db.all(`
    SELECT gb.user_id, gb.reason, gb.created_at, u.username, u.display_name, u.avatar_url, bu.username AS by_username
    FROM global_bans gb JOIN users u ON u.id = gb.user_id JOIN users bu ON bu.id = gb.banned_by
    ORDER BY gb.created_at DESC`);
  return { items: rows };
}

async function communityBan(req, res) {
  const db = getDb();
  const communityId = toId(req.params.id);
  const userId = toId(req.params.userId);
  const c = await db.get('SELECT id FROM communities WHERE id = ?', [communityId]);
  if (!c) throw notFound('Сообщество не найдено');
  const canDo = req.user.role === 'admin' || req.user.role === 'mod' || await isKeeperOfCommunity(db, req.user.id, communityId);
  if (!canDo) throw forbidden('Нет прав');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : '';
  await db.run('INSERT OR REPLACE INTO community_bans (community_id, user_id, banned_by, reason) VALUES (?, ?, ?, ?)', [communityId, userId, req.user.id, reason]);
  await systemMessage(db, userId, `Вы забанены в сообществе #${communityId}. Причина: ${reason || 'не указана'}.`, 'community_ban');
  res.status(201);
  return { community_id: communityId, user_id: userId, banned: true };
}

async function communityUnban(req) {
  const db = getDb();
  const communityId = toId(req.params.id);
  const userId = toId(req.params.userId);
  const canDo = req.user.role === 'admin' || req.user.role === 'mod' || await isKeeperOfCommunity(db, req.user.id, communityId);
  if (!canDo) throw forbidden('Нет прав');
  const { changes } = await db.run('DELETE FROM community_bans WHERE community_id = ? AND user_id = ?', [communityId, userId]);
  if (!changes) throw notFound('Пользователь не забанен в этом сообществе');
  return { community_id: communityId, user_id: userId, banned: false };
}

async function listCommunityBans(req) {
  const db = getDb();
  const communityId = toId(req.params.id);
  const canSee = req.user.role === 'admin' || req.user.role === 'mod' || await isKeeperOfCommunity(db, req.user.id, communityId);
  if (!canSee) throw forbidden('Нет прав');
  const rows = await db.all(`
    SELECT cb.reason, cb.created_at, u.username, u.display_name, u.avatar_url
    FROM community_bans cb JOIN users u ON u.id = cb.user_id
    WHERE cb.community_id = ? ORDER BY cb.created_at DESC`, [communityId]);
  return { items: rows };
}

async function canSeeAppeal(db, user, appeal) {
  if (appeal.user_id === user.id) return true;
  if (appeal.target_type === 'user_ban') return user.role === 'admin';
  if (user.role === 'admin' || user.role === 'mod') return true;
  return isKeeperOfCommunityOfPost(db, user.id, appeal.target_id);
}

async function createAppeal(req, res) {
  const db = getDb();
  const targetType = String(req.body?.target_type || '');
  if (!['post_ban', 'user_ban'].includes(targetType)) throw badRequest('target_type: post_ban|user_ban');
  const targetId = toId(req.body?.target_id, 'target_id');
  const text = requireText(req.body?.text, 'Текст апелляции', 2000, 10);

  if (targetType === 'post_ban') {
    const p = await db.get('SELECT author_id, is_hidden FROM posts WHERE id = ?', [targetId]);
    if (!p) throw notFound('Пост не найден');
    if (p.author_id !== req.user.id) throw forbidden('Только автор');
    if (!p.is_hidden) throw badRequest('Пост не скрыт');
  } else {
    if (targetId !== req.user.id) throw forbidden('Только за себя');
    const ban = await db.get('SELECT 1 FROM global_bans WHERE user_id = ?', [targetId]);
    if (!ban) throw badRequest('Вы не забанены');
  }
  const pending = await db.get(
    "SELECT 1 FROM appeals WHERE user_id = ? AND target_type = ? AND target_id = ? AND status = 'pending'",
    [req.user.id, targetType, targetId]);
  if (pending) throw badRequest('Уже на рассмотрении');

  const r = await db.run(
    'INSERT INTO appeals (user_id, target_type, target_id, text) VALUES (?, ?, ?, ?)',
    [req.user.id, targetType, targetId, text]);
  res.status(201);
  return { appeal_id: r.lastID };
}

async function listAppeals(req) {
  const db = getDb();
  const status = req.query.status || 'pending';
  const rows = await db.all(`
    SELECT a.*, u.id AS u_id, u.username AS u_username, u.display_name AS u_display_name, u.avatar_url AS u_avatar_url, u.role AS u_role
    FROM appeals a JOIN users u ON u.id = a.user_id
    WHERE a.status = ? ORDER BY a.id DESC LIMIT 100`, [status]);
  const items = [];
  for (const a of rows) if (await canSeeAppeal(db, req.user, a)) items.push({
    id: a.id, user: publicUser(a, 'u_'),
    target_type: a.target_type, target_id: a.target_id,
    text: a.text, status: a.status, created_at: a.created_at,
  });
  return { items };
}

async function resolveAppeal(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const a = await db.get('SELECT * FROM appeals WHERE id = ?', [id]);
  if (!a) throw notFound('Апелляция не найдена');
  if (!(await canSeeAppeal(db, req.user, a))) throw forbidden('Нет прав');
  if (a.user_id === req.user.id) throw forbidden('Нельзя рассматривать свою апелляцию');
  if (a.status !== 'pending') throw badRequest('Уже обработана');

  const approve = req.body?.approve === true;
  const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 1000) : null;
  const status = approve ? 'resolved' : 'rejected';

  await tx(async (db) => {
    if (approve) {
      if (a.target_type === 'post_ban') {
        await db.run('UPDATE posts SET is_hidden = 0, hidden_reason = NULL WHERE id = ?', [a.target_id]);
        await systemMessage(db, a.user_id, `Ваша апелляция одобрена. Пост #${a.target_id} восстановлен.`, 'appeal_approved');
      } else {
        await db.run('DELETE FROM global_bans WHERE user_id = ?', [a.user_id]);
        await systemMessage(db, a.user_id, 'Ваша апелляция одобрена. Вы разбанены.', 'appeal_approved');
      }
    } else {
      await systemMessage(db, a.user_id, `Ваша апелляция была отклонена. ${note || ''}`, 'appeal_rejected');
    }
    await db.run(
      "UPDATE appeals SET status = ?, resolved_by = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), resolution_note = ? WHERE id = ?",
      [status, req.user.id, note, id]);
  });

  return { appeal_id: id, status };
}

// Обновленные hidePost / hideComment (добавлено hidden_by)
async function hidePost(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const p = await db.get('SELECT id, author_id FROM posts WHERE id = ?', [id]);
  if (!p) throw notFound('Пост не найден');
  if (!(await canModeratePost(db, req.user, id))) throw forbidden('Нет прав');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : '';
  await tx(async (db) => {
    await db.run('UPDATE posts SET is_hidden = 1, hidden_reason = ?, hidden_by = ? WHERE id = ?', [reason, req.user.id, id]);
    if (p.author_id !== req.user.id) {
      await notify(db, { userId: p.author_id, type: 'system', actorId: req.user.id, postId: id, payload: { reason } });
      await systemMessage(db, p.author_id, `Ваш пост #${id} скрыт модератором. Причина: ${reason || 'не указана'}. Вы можете подать апелляцию.`, 'post_hidden');
    }
  });
  return { post_id: id, is_hidden: true };
}

async function hideComment(req) {
  const db = getDb();
  const id = toId(req.params.commentId);
  const c = await db.get('SELECT id, author_id FROM post_comments WHERE id = ?', [id]);
  if (!c) throw notFound('Комментарий не найден');
  if (!(await canModerateComment(db, req.user, id))) throw forbidden('Нет прав');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : '';
  await tx(async (db) => {
    await db.run('UPDATE post_comments SET is_hidden = 1, hidden_reason = ?, hidden_by = ? WHERE id = ?', [reason, req.user.id, id]);
    if (c.author_id !== req.user.id) await systemMessage(db, c.author_id, `Ваш комментарий #${id} скрыт. Причина: ${reason || 'не указана'}.`, 'comment_hidden');
  });
  return { comment_id: id, is_hidden: true };
}

// --- НОВЫЕ ФУНКЦИИ ДЛЯ МОДЕРА* ---

async function createReportAppeal(req, res) {
  const db = getDb();
  const reportId = toId(req.body?.report_id, 'report_id');
  const text = requireText(req.body?.text, 'Текст', 2000, 10);

  const report = await db.get('SELECT * FROM reports WHERE id = ? AND reporter_id = ?', [reportId, req.user.id]);
  if (!report) throw notFound('Жалоба не найдена');
  if (report.status !== 'rejected') throw badRequest('Оспорить можно только отклоненную жалобу');

  const r = await db.run('INSERT INTO report_appeals (report_id, user_id, text) VALUES (?, ?, ?)', [reportId, req.user.id, text]);
  res.status(201);
  return { appeal_id: r.lastID };
}

async function listReportAppeals(req) {
  const db = getDb();
  const status = req.query.status || 'pending';
  
  const rows = await db.all(`
    SELECT ra.*, u.username AS u_username, u.display_name AS u_display_name, 
           r.reason AS report_reason, r.target_type, r.target_id, r.resolved_by AS mod_id,
           mu.username AS mod_username
    FROM report_appeals ra
    JOIN users u ON u.id = ra.user_id
    JOIN reports r ON r.id = ra.report_id
    LEFT JOIN users mu ON mu.id = r.resolved_by
    WHERE ra.status = ? ORDER BY ra.id DESC
  `, [status]);

  return { items: rows };
}

async function resolveReportAppeal(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const ra = await db.get('SELECT * FROM report_appeals WHERE id = ?', [id]);
  if (!ra) throw notFound('Апелляция не найдена');
  if (ra.status !== 'pending') throw badRequest('Уже обработана');

  const approve = req.body?.approve === true;
  const status = approve ? 'resolved' : 'rejected';

  await tx(async (db) => {
    await db.run(
      "UPDATE report_appeals SET status = ?, resolved_by = ? WHERE id = ?",
      [status, req.user.id, id]
    );
    
    if (approve) {
      // Если одобрено — скрываем контент принудительно
      const rep = await db.get('SELECT * FROM reports WHERE id = ?', [ra.report_id]);
      if (rep.target_type === 'post') {
        await db.run('UPDATE posts SET is_hidden = 1, hidden_reason = ? WHERE id = ?', ['Решение глобального модератора', rep.target_id]);
      } else if (rep.target_type === 'comment') {
        await db.run('UPDATE post_comments SET is_hidden = 1, hidden_reason = ? WHERE id = ?', ['Решение глобального модератора', rep.target_id]);
      }
      await db.run("UPDATE reports SET status = 'resolved' WHERE id = ?", [ra.report_id]);
      await systemMessage(db, ra.user_id, 'Ваша спорная жалоба одобрена. Контент скрыт.', 'appeal_approved');
    } else {
      await systemMessage(db, ra.user_id, 'Ваша спорная жалоба отклонена. Решение модера сообщества остается в силе.', 'appeal_rejected');
    }
  });

  return { appeal_id: id, status };
}

module.exports = {
  createReport, listReports, resolveReport,
  hidePost, unhidePost, hideComment, unhideComment,
  globalBan, globalUnban, listGlobalBans,
  communityBan, communityUnban, listCommunityBans,
  createAppeal, listAppeals, resolveAppeal, createReportAppeal, listReportAppeals, resolveReportAppeal
};