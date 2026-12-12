// Server/db/seed.js
const bcrypt = require('bcryptjs');
const { getDb, tx } = require('./db');

async function seedIfEmpty() {
  const db = getDb();
  const { n } = await db.get('SELECT COUNT(*) AS n FROM users');
  if (n > 0) return false;

  const hash = bcrypt.hashSync('password123', 10);

  await tx(async (db) => {
    const addUser = await db.prepare(
      `INSERT INTO users (username, email, password_hash, display_name, bio, role)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    // sqlite-пакет не поддерживает .prepare().run() таким же образом,
    // поэтому через run с параметрами:
    const admin = (await db.run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, role)
      VALUES (?, ?, ?, ?, ?, ?)`,
      ['admin', 'admin@example.com', hash, 'Администратор', 'Слежу за порядком.', 'admin']
    )).lastID;
    const anna = (await db.run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, role)
      VALUES (?, ?, ?, ?, ?, ?)`,
      ['anna', 'anna@example.com', hash, 'Анна Петрова', 'Фронтенд, кофе и котики.', 'mod']
    )).lastID;
    const ivan = (await db.run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, role)
      VALUES (?, ?, ?, ?, ?, ?)`,
      ['ivan', 'ivan@example.com', hash, 'Иван Смирнов', 'Пишу бэкенд на Node.js.', 'user']
    )).lastID;


    const texts = [
      [ivan, 'Перевёл проект на SQLite — запуск за секунду, никаких контейнеров.'],
      [anna, 'Тёмная тема на CSS-переменных — 20 строк кода. Почему я не сделала это раньше?'],
      [admin, 'Добро пожаловать на Твиттер-Форум! Правила — в разделе «Общее».'],
    ];
    for (let i = 0; i < 30; i++) {
      const [author, text] = texts[i % texts.length];
      await db.run('INSERT INTO posts (author_id, text) VALUES (?, ?)', [author, `${text} #${i + 1}`]);
    }





    await db.run('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)', [ivan, anna]);

    const conv = (await db.run(
    'INSERT INTO conversations (user_a_id, user_b_id) VALUES (?, ?)',
    [anna, ivan]
    )).lastID;
    const msg = (await db.run(
      'INSERT INTO messages (conversation_id, sender_id, recipient_id, text) VALUES (?, ?, ?, ?)',
      [conv, anna, ivan, 'Привет! Посмотришь мой PR?']
    )).lastID;
    await db.run(
      `UPDATE conversations
       SET last_message_id = ?, last_message_at = (SELECT created_at FROM messages WHERE id = ?)
       WHERE id = ?`,
      [msg, msg, conv]
    );

      // --- демо-теги и сообщество ---
  for (const name of ['нейросети', 'кино', 'frontend', 'дизайн']) {
    await db.run('INSERT OR IGNORE INTO tags (name) VALUES (?)', [name]);
  }
  const tagFrontend = (await db.get('SELECT id FROM tags WHERE name = ?', ['frontend'])).id;
  const tagAI      = (await db.get('SELECT id FROM tags WHERE name = ?', ['нейросети'])).id;

  const devPost = (await db.run(
    'INSERT INTO posts (author_id, text, title, post_type) VALUES (?, ?, ?, ?)',
    [ivan, 'Пишу про нейросети в вебе: пример архитектуры ассистента.', 'Архитектура нейро-ассистента', 'post']
  )).lastID;
  await db.run('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)', [devPost, tagAI]);

  const feCommunity = (await db.run(
    'INSERT INTO communities (tag_id, description, rules) VALUES (?, ?, ?)',
    [tagFrontend, 'Всё про фронтенд: React, Vue, CSS, тулинг.', '1. Быть вежливым\n2. Без спама']
  )).lastID;
  await db.run(
    'INSERT INTO community_keepers (community_id, user_id, appointed_by) VALUES (?, ?, ?)',
    [feCommunity, anna, admin]
  );
  await db.run(
    'INSERT INTO community_subscriptions (user_id, community_id, notify_new_posts) VALUES (?, ?, ?)',
    [anna, feCommunity, 1]
  );
  });

  return true;
}

module.exports = { seedIfEmpty };

// Запуск напрямую: node db/seed.js
if (require.main === module) {
  (async () => {
    const { initDb } = require('./db');
    await initDb();
    const ok = await seedIfEmpty();
    console.log(ok ? 'Демо-данные добавлены' : 'База уже заполнена, пропускаю');
    process.exit(0);
  })();
}