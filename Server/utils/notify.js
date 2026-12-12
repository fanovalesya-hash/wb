const socket = require('../socket');

async function notify(db, { userId, type, actorId = null, postId = null, commentId = null, communityId = null, payload = {} }) {
  if (!userId) return;
  if (actorId !== null && actorId === userId) return;
  
  await db.run(
    `INSERT INTO notifications (user_id, type, actor_id, post_id, comment_id, community_id, payload)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, type, actorId, postId, commentId, communityId, JSON.stringify(payload)]
  );

  try {
    socket.getIO().to(`user_${userId}`).emit('notification');
  } catch (e) { console.error('Socket error', e.message); }
}

async function systemMessage(db, userId, text, type = 'info') {
  const r = await db.run(
    'INSERT INTO system_messages (user_id, type, text) VALUES (?, ?, ?)',
    [userId, type, text]
  );
  
  try {
    socket.getIO().to(`user_${userId}`).emit('system_message', { id: r.lastID, text, type, created_at: new Date().toISOString() });
  } catch (e) { console.error('Socket error', e.message); }
}

module.exports = { notify, systemMessage };