const { getDb, tx } = require('../db/db');
const { config } = require('../config');
const { badRequest, forbidden, notFound, toId, requireText, pageParams } = require('../utils/http');
const { publicUser, buildTree } = require('../utils/serialize');
const { notify } = require('../utils/notify');
const { checkCrystallization } = require('../services/crystallization');

const POST_SELECT = `
  SELECT p.*,
         (SELECT COUNT(*) FROM posts r WHERE r.reply_to_post_id = p.id) AS thread_count,
         u.id AS a_id, u.username AS a_username, u.display_name AS a_display_name, u.avatar_url AS a_avatar_url, u.role AS a_role,
         o.id AS o_post_id, o.text AS o_text, o.title AS o_title, o.created_at AS o_created_at,
         o.likes_count AS o_likes_count, o.reposts_count AS o_reposts_count, o.comments_count AS o_comments_count,
         o.images AS o_images, o.post_type AS o_post_type,
         ou.id AS ou_id, ou.username AS ou_username, ou.display_name AS ou_display_name, ou.avatar_url AS ou_avatar_url, ou.role AS ou_role,
         EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id = COALESCE(p.repost_of_id, p.id) AND l.user_id = ?) AS liked,
         EXISTS(SELECT 1 FROM posts r WHERE r.repost_of_id = COALESCE(p.repost_of_id, p.id) AND r.author_id = ?) AS reposted,
         EXISTS(SELECT 1 FROM bookmarks b WHERE b.post_id = COALESCE(p.repost_of_id, p.id) AND b.user_id = ?) AS bookmarked
  FROM posts p
  JOIN users u ON u.id = p.author_id
  LEFT JOIN posts o ON o.id = p.repost_of_id
  LEFT JOIN users ou ON ou.id = o.author_id`;

function serializePost(row) {
  const base = {
    id: row.id,
    author: publicUser(row, 'a_'),
    created_at: row.created_at,
    liked: !!row.liked,
    reposted: !!row.reposted,
    bookmarked: !!row.bookmarked,
    images: row.images ? JSON.parse(row.images) : [],
    reply_to_post_id: row.reply_to_post_id,
    thread_count: row.thread_count,
    post_type: row.post_type || 'note',
    title: row.title || null,
    is_hidden: !!row.is_hidden,
    hidden_reason: row.hidden_reason || null,
  };
  if (row.repost_of_id) {
    return {
      ...base,
      type: 'repost',
      original: row.o_post_id ? {
        id: row.o_post_id,
        text: row.o_text,
        title: row.o_title || null,
        post_type: row.o_post_type || 'note',
        author: publicUser(row, 'ou_'),
        created_at: row.o_created_at,
        likes_count: row.o_likes_count,
        reposts_count: row.o_reposts_count,
        comments_count: row.o_comments_count,
        images: row.o_images ? JSON.parse(row.o_images) : [],
      } : null,
    };
  }
  return {
    ...base,
    type: 'post',
    text: row.text,
    likes_count: row.likes_count,
    reposts_count: row.reposts_count,
    comments_count: row.comments_count,
  };
}

async function loadTagsByPosts(db, postIds) {
  if (!postIds.length) return {};
  const rows = await db.all(`
    SELECT pt.post_id, t.id, t.name,
      CASE WHEN c.id IS NOT NULL THEN 1 ELSE 0 END AS is_community,
      c.id AS community_id
    FROM post_tags pt
    JOIN tags t ON t.id = pt.tag_id
    LEFT JOIN communities c ON c.tag_id = t.id
    WHERE pt.post_id IN (${postIds.map(() => '?').join(',')})
  `, postIds);
  const map = {};
  for (const r of rows) {
    if (!map[r.post_id]) map[r.post_id] = [];
    map[r.post_id].push({
      id: r.id, name: r.name,
      is_community: !!r.is_community,
      community_id: r.community_id,
    });
  }
  return map;
}

async function pickTopComment(db, postId, hasTags) {
  if (!hasTags) {
    return await db.get(`
      SELECT c.id, c.parent_id, c.quote_comment_id, c.text, c.created_at, c.likes_count, c.is_solution,
        u.id AS a_id, u.username AS a_username, u.display_name AS a_display_name, u.avatar_url AS a_avatar_url, u.role AS a_role
      FROM post_comments c JOIN users u ON u.id = c.author_id
      WHERE c.post_id = ? AND c.is_hidden = 0
      ORDER BY c.likes_count DESC, c.id DESC LIMIT 1
    `, [postId]).then(c => c ? {
      id: c.id, parent_id: c.parent_id, quote_comment_id: c.quote_comment_id,
      text: c.text, created_at: c.created_at,
      author: publicUser(c, 'a_'),
      likes_count: c.likes_count, is_solution: !!c.is_solution, children: [],
    } : null);
  }
  return await db.get(`
    SELECT c.id, c.parent_id, c.quote_comment_id, c.text, c.created_at, c.likes_count, c.is_solution,
      c.likes_count * (1.0 + MAX(0, COALESCE(tr.score, 0)) / 10.0) AS weight,
      u.id AS a_id, u.username AS a_username, u.display_name AS a_display_name, u.avatar_url AS a_avatar_url, u.role AS a_role
    FROM post_comments c JOIN users u ON u.id = c.author_id
    LEFT JOIN tag_reputation tr ON tr.user_id = c.author_id AND tr.tag_id = (SELECT MIN(tag_id) FROM post_tags WHERE post_id = ?)
    WHERE c.post_id = ? AND c.is_hidden = 0
    ORDER BY weight DESC, c.id DESC LIMIT 1
  `, [postId, postId]).then(c => c ? {
    id: c.id, parent_id: c.parent_id, quote_comment_id: c.quote_comment_id,
    text: c.text, created_at: c.created_at,
    author: publicUser(c, 'a_'),
    likes_count: c.likes_count, is_solution: !!c.is_solution, children: [],
  } : null);
}

async function listPosts({ me, cursor, limit, where, params = [] }) {
  const db = getDb();
  let sql = `${POST_SELECT} WHERE ${where}`;
  const args = [me, me, me, ...params];
  if (cursor) { sql += ` AND p.id < ?`; args.push(cursor); }
  sql += ` ORDER BY p.id DESC LIMIT ?`;
  args.push(limit + 1);

  const rows = await db.all(sql, args);
  const hasMore = rows.length > limit;
  const postRows = rows.slice(0, limit);

  const tagsByPost = await loadTagsByPosts(db, postRows.map(r => r.id));

  const items = [];
  for (const row of postRows) {
    const item = serializePost(row);
    const tags = tagsByPost[row.id] || [];
    if (item.type === 'repost' && item.original) {
      item.original.tags = tags;
    } else {
      item.tags = tags;
    }

    const targetCommentsCount = item.type === 'repost' && item.original ? item.original.comments_count : item.comments_count;
    if (targetCommentsCount > 0) {
      const targetId = item.type === 'repost' && item.original ? item.original.id : row.id;
      const targetHasTags = (item.type === 'repost' && item.original ? item.original.tags : item.tags)?.length > 0;
      const top = await pickTopComment(db, targetId, targetHasTags);
      if (item.type === 'repost' && item.original) item.original.top_comment = top;
      else item.top_comment = top;
    }
    items.push(item);
  }
  return { items, next_cursor: hasMore ? items[items.length - 1].id : null };
}

async function getPostRow(id, me) {
  const db = getDb();
  return await db.get(`${POST_SELECT} WHERE p.id = ?`, [me, me, me, id]);
}

async function feed(req) {
  const me = req.user?.id ?? 0;
  const { limit, cursor } = pageParams(req.query, config.pageSize);
  const scope = req.query.scope === 'following' && req.user ? 'following' : 'all';
  const filter = ['notes', 'community'].includes(req.query.filter) ? req.query.filter : 'all';

  let where = `(p.reply_to_post_id IS NULL OR p.repost_of_id IS NOT NULL) AND p.is_hidden = 0`;
  const params = [];

  if (scope === 'following' && req.user) {
    where += ` AND (
      p.author_id = ?
      OR p.author_id IN (SELECT following_id FROM follows WHERE follower_id = ?)
      OR EXISTS(
        SELECT 1 FROM post_tags pt
        JOIN communities c ON c.tag_id = pt.tag_id
        JOIN community_subscriptions cs ON cs.community_id = c.id
        WHERE pt.post_id = p.id AND cs.user_id = ?
      )
    )`;
    params.push(me, me, me);
  }

  if (filter === 'notes') where += ` AND p.post_type = 'note'`;
  else if (filter === 'community') where += ` AND p.post_type = 'post'`;
  if (req.query.community_id) {
    where += ` AND EXISTS(
      SELECT 1 FROM post_tags pt
      JOIN communities c ON c.tag_id = pt.tag_id
      WHERE pt.post_id = p.id AND c.id = ?
    )`;
    params.push(toId(req.query.community_id, 'community_id'));
  }
  if (me > 0) {
    where += ` AND NOT (p.repost_of_id IS NULL AND EXISTS(SELECT 1 FROM posts r WHERE r.repost_of_id = p.id AND r.author_id = ?))`;
    params.push(me);
  }

  return { scope, filter, ...(await listPosts({ me, cursor, limit, where, params })) };
}

async function getPost(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const me = req.user?.id ?? 0;

  const post = await getPostRow(id, me);
  if (!post) throw notFound('Пост не найден');

  const tags = (await loadTagsByPosts(db, [post.repost_of_id || post.id]))[post.repost_of_id || post.id] || [];

  if (post.is_hidden) {
    const canSee = req.user && (req.user.id === post.author_id || ['admin', 'mod'].includes(req.user.role));
    if (!canSee) throw notFound('Пост не найден');
  }

  let thread = [serializePost(post)];
  if ((post.post_type || 'note') === 'note' && !post.repost_of_id) {
    let rootId = id;
    let cur = post;
    while (cur && cur.reply_to_post_id) {
      rootId = cur.reply_to_post_id;
      cur = await db.get('SELECT reply_to_post_id FROM posts WHERE id = ?', [rootId]);
    }
    const threadRows = await db.all(`
      WITH RECURSIVE thread AS (
        SELECT id FROM posts WHERE id = ?
        UNION ALL
        SELECT p.id FROM posts p JOIN thread t ON p.reply_to_post_id = t.id
      )
      ${POST_SELECT}
      WHERE p.id IN (SELECT id FROM thread)
      ORDER BY p.created_at ASC, p.id ASC
    `, [rootId, me, me, me]);
    const threadTags = await loadTagsByPosts(db, threadRows.map(r => r.id));
    thread = threadRows.map(r => {
      const item = serializePost(r);
      item.tags = threadTags[r.id] || [];
      return item;
    });
  }

  const targetId = post.repost_of_id || post.id;
  const commentsRows = await db.all(
    `SELECT c.id, c.parent_id, c.quote_comment_id, c.text, c.created_at, c.likes_count, c.is_solution,
            u.id AS a_id, u.username AS a_username, u.display_name AS a_display_name, u.avatar_url AS a_avatar_url, u.role AS a_role
     FROM post_comments c JOIN users u ON u.id = c.author_id
     WHERE c.post_id = ? AND c.is_hidden = 0 ORDER BY c.id`,
    [targetId]
  );
  const comments = commentsRows.map(c => ({
    id: c.id, parent_id: c.parent_id, quote_comment_id: c.quote_comment_id,
    text: c.text, created_at: c.created_at,
    author: publicUser(c, 'a_'),
    likes_count: c.likes_count, is_solution: !!c.is_solution,
  }));

  const topComment = comments.length > 0
    ? await pickTopComment(db, targetId, tags.length > 0)
    : null;

  const result = serializePost(post);
  if (result.type === 'repost' && result.original) {
    result.original.tags = tags;
    result.original.top_comment = topComment;
  } else {
    result.tags = tags;
    result.top_comment = topComment;
  }

  return { post: result, thread, comments: buildTree(comments) };
}

async function createPost(req, res) {
  const db = getDb();
  const images = Array.isArray(req.body?.images) ? JSON.stringify(req.body.images) : '[]';
  const replyTo = req.body?.reply_to_post_id ? toId(req.body.reply_to_post_id, 'reply_to_post_id') : null;

  const rawTags = Array.isArray(req.body?.tags) ? req.body.tags : [];
  const tagNames = rawTags
    .map(t => String(t || '').trim().replace(/^#/, ''))
    .filter(Boolean)
    .map(t => t.slice(0, 64))
    .slice(0, 10);
  const hasTags = tagNames.length > 0;

  let text, title = null, postType = 'note';

  if (hasTags) {
    postType = 'post';
    title = requireText(req.body?.title, 'Заголовок', config.titleMaxLength, 1);
    text = requireText(req.body?.text, 'Текст', config.postMaxLength, 1);
  } else {
    text = req.body?.text ? requireText(req.body.text, 'Текст', config.noteMaxLength) : '';
    if (!text && images === '[]') throw badRequest('Пост не может быть пустым');
  }

  if (replyTo) {
    const parent = await db.get('SELECT id, post_type FROM posts WHERE id = ?', [replyTo]);
    if (!parent) throw notFound('Родительский пост не найден');
    if ((parent.post_type || 'note') !== 'note') throw badRequest('Ветки доступны только для заметок');
  }

  // resolve/create tags
  const tagIds = [];
  for (const name of tagNames) {
    await db.run('INSERT OR IGNORE INTO tags (name) VALUES (?)', [name]);
    const tag = await db.get('SELECT id FROM tags WHERE name = ?', [name]);
    if (tag) tagIds.push(tag.id);
  }

  // Проверка бана в сообществах, к которым относятся теги
  for (const tagId of tagIds) {
    const community = await db.get('SELECT id FROM communities WHERE tag_id = ?', [tagId]);
    if (community) {
      const banned = await db.get(
        'SELECT 1 FROM community_bans WHERE community_id = ? AND user_id = ?',
        [community.id, req.user.id]
      );
      if (banned) throw forbidden(`Вы забанены в сообществе #${community.id}`);
    }
  }

  const postId = await tx(async (db) => {
    const r = await db.run(
      'INSERT INTO posts (author_id, text, title, images, reply_to_post_id, post_type) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, text, title, images, replyTo, postType]
    );
    const id = r.lastID;
    for (const tagId of tagIds) {
      await db.run('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)', [id, tagId]);
    }

    if (!replyTo) {
      const recipients = new Set();
      const authorSubs = await db.all('SELECT follower_id FROM author_subscriptions WHERE author_id = ?', [req.user.id]);
      for (const s of authorSubs) recipients.add(s.follower_id);
      if (tagIds.length) {
        const communitySubs = await db.all(`
          SELECT DISTINCT cs.user_id FROM community_subscriptions cs
          JOIN communities c ON c.id = cs.community_id
          WHERE c.tag_id IN (${tagIds.map(() => '?').join(',')}) AND cs.notify_new_posts = 1
        `, tagIds);
        for (const s of communitySubs) recipients.add(s.user_id);
      }
      for (const uid of recipients) {
        await notify(db, { userId: uid, type: 'new_post', actorId: req.user.id, postId: id });
      }
    }

    return id;
  });

  for (const tagId of tagIds) {
    try { await checkCrystallization(tagId); } catch (_) { /* не роняем создание поста */ }
  }

  res.status(201);
  return { post: serializePost(await getPostRow(postId, req.user.id)) };
}

async function editPost(req) {
  const db = getDb();
  const id = toId(req.params.id);
  const post = await db.get('SELECT author_id, post_type FROM posts WHERE id = ?', [id]);
  if (!post) throw notFound('Пост не найден');
  if (post.author_id !== req.user.id) throw forbidden('Можно редактировать только свои посты');

  const isCommunity = (post.post_type || 'note') === 'post';

  let text = null, title = null;
  if (typeof req.body?.text === 'string') {
    text = requireText(req.body.text, 'Текст', isCommunity ? config.postMaxLength : config.noteMaxLength);
  }
  if (isCommunity && typeof req.body?.title === 'string') {
    title = requireText(req.body.title, 'Заголовок', config.titleMaxLength, 1);
  }
  const images = Array.isArray(req.body?.images) ? JSON.stringify(req.body.images) : null;

  if (text === null && title === null && images === null) throw badRequest('Нет полей для обновления');
  if (!isCommunity) {
    const finalText = text ?? (await db.get('SELECT text FROM posts WHERE id = ?', [id])).text;
    if (!finalText && (images === '[]' || images === null)) throw badRequest('Пост не может быть пустым');
  }

  const fields = [], values = [];
  if (text !== null) { fields.push('text = ?'); values.push(text); }
  if (title !== null) { fields.push('title = ?'); values.push(title); }
  if (images !== null) { fields.push('images = ?'); values.push(images); }
  values.push(id);
  await db.run(`UPDATE posts SET ${fields.join(', ')} WHERE id = ?`, values);

  return { post: serializePost(await getPostRow(id, req.user.id)) };
}

async function deletePost(req) {
  const id = toId(req.params.id);
  await tx(async (db) => {
    const post = await db.get('SELECT id, author_id, repost_of_id FROM posts WHERE id = ?', [id]);
    if (!post) throw notFound('Пост не найден');
    const canModerate = ['admin', 'mod'].includes(req.user.role);
    if (post.author_id !== req.user.id && !canModerate) throw forbidden('Можно удалять только свои посты');
    if (post.repost_of_id) {
      await db.run('UPDATE posts SET reposts_count = reposts_count - 1 WHERE id = ?', [post.repost_of_id]);
    }
    await db.run('DELETE FROM posts WHERE id = ?', [id]);
  });
  return { deleted: true, id };
}

async function toggleLike(req, res) {
  const id = toId(req.params.id);
  const result = await tx(async (db) => {
    const post = await db.get('SELECT id, author_id, repost_of_id FROM posts WHERE id = ?', [id]);
    if (!post) throw notFound('Пост не найден');
    const targetId = post.repost_of_id || post.id;
    const target = await db.get('SELECT id, author_id FROM posts WHERE id = ?', [targetId]);

    const removed = await db.run('DELETE FROM post_likes WHERE user_id = ? AND post_id = ?', [req.user.id, targetId]);
    const liked = removed.changes === 0;
    if (liked) await db.run('INSERT INTO post_likes (user_id, post_id) VALUES (?, ?)', [req.user.id, targetId]);

    const delta = liked ? 1 : -1;
    await db.run('UPDATE posts SET likes_count = likes_count + ? WHERE id = ?', [delta, targetId]);

    if (target.author_id !== req.user.id) {
      await db.run('UPDATE users SET karma = karma + ? WHERE id = ?', [delta, target.author_id]);
      const postTags = await db.all('SELECT tag_id FROM post_tags WHERE post_id = ?', [targetId]);
      for (const pt of postTags) {
        await db.run(`
          INSERT INTO tag_reputation (user_id, tag_id, score, updated_at)
          VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
          ON CONFLICT(user_id, tag_id) DO UPDATE SET score = score + ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        `, [target.author_id, pt.tag_id, delta, delta]);
      }
      if (liked) await notify(db, { userId: target.author_id, type: 'like', actorId: req.user.id, postId: targetId });
    }

    const { likes_count } = await db.get('SELECT likes_count FROM posts WHERE id = ?', [targetId]);
    return { post_id: targetId, liked, likes_count };
  });
  res.status(200);
  return result;
}

async function toggleRepost(req) {
  const id = toId(req.params.id);
  return await tx(async (db) => {
    const post = await db.get('SELECT id, author_id, repost_of_id FROM posts WHERE id = ?', [id]);
    if (!post) throw notFound('Пост не найден');
    const targetId = post.repost_of_id || post.id;
    const target = await db.get('SELECT author_id FROM posts WHERE id = ?', [targetId]);
    if (target.author_id === req.user.id) throw badRequest('Нельзя репостнуть собственный пост');

    const removed = await db.run('DELETE FROM posts WHERE author_id = ? AND repost_of_id = ?', [req.user.id, targetId]);
    const reposted = removed.changes === 0;
    if (reposted) await db.run('INSERT INTO posts (author_id, repost_of_id) VALUES (?, ?)', [req.user.id, targetId]);
    await db.run('UPDATE posts SET reposts_count = reposts_count + ? WHERE id = ?', [reposted ? 1 : -1, targetId]);

    if (reposted) await notify(db, { userId: target.author_id, type: 'repost', actorId: req.user.id, postId: targetId });

    const { reposts_count } = await db.get('SELECT reposts_count FROM posts WHERE id = ?', [targetId]);
    return { post_id: targetId, reposted, reposts_count };
  });
}

async function addComment(req, res) {
  const id = toId(req.params.id);

  // Проверка бана в сообществах поста
  const postForBan = await (async () => {
    const db = getDb();
    const p = await db.get('SELECT id, repost_of_id FROM posts WHERE id = ?', [id]);
    if (!p) throw notFound('Пост не найден');
    return p;
  })();
  const targetForBan = postForBan.repost_of_id || postForBan.id;
  const postTagsForBan = await getDb().all('SELECT tag_id FROM post_tags WHERE post_id = ?', [targetForBan]);
  for (const pt of postTagsForBan) {
    const community = await getDb().get('SELECT id FROM communities WHERE tag_id = ?', [pt.tag_id]);
    if (community) {
      const banned = await getDb().get(
        'SELECT 1 FROM community_bans WHERE community_id = ? AND user_id = ?',
        [community.id, req.user.id]
      );
      if (banned) throw forbidden(`Вы забанены в сообществе #${community.id}`);
    }
  }

  const comment = await tx(async (db) => {
    const post = await db.get('SELECT id, author_id, repost_of_id FROM posts WHERE id = ?', [id]);
    if (!post) throw notFound('Пост не найден');
    const targetId = post.repost_of_id || post.id;

    const text = requireText(req.body?.text, 'Комментарий', config.commentMaxLength);
    let parentId = null, quoteId = null;

    if (req.body?.parent_id) {
      parentId = toId(req.body.parent_id, 'parent_id');
      const parent = await db.get('SELECT post_id FROM post_comments WHERE id = ?', [parentId]);
      if (!parent || parent.post_id !== targetId) throw badRequest('Родительский комментарий не найден');
    }
    if (req.body?.quote_comment_id) {
      quoteId = toId(req.body.quote_comment_id, 'quote_comment_id');
      const q = await db.get('SELECT post_id FROM post_comments WHERE id = ?', [quoteId]);
      if (!q || q.post_id !== targetId) throw badRequest('Цитируемый комментарий не найден');
    }

    const result = await db.run(
      'INSERT INTO post_comments (post_id, author_id, parent_id, quote_comment_id, text) VALUES (?, ?, ?, ?, ?)',
      [targetId, req.user.id, parentId, quoteId, text]
    );
    await db.run('UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?', [targetId]);

    const recipients = new Set();
    if (post.author_id !== req.user.id) recipients.add(post.author_id);
    if (parentId) {
      const pa = await db.get('SELECT author_id FROM post_comments WHERE id = ?', [parentId]);
      if (pa && pa.author_id !== req.user.id) recipients.add(pa.author_id);
    }
    for (const uid of recipients) {
      await notify(db, { userId: uid, type: 'comment', actorId: req.user.id, postId: targetId, commentId: result.lastID });
    }

    return await db.get('SELECT id, parent_id, quote_comment_id, text, created_at, likes_count FROM post_comments WHERE id = ?', [result.lastID]);
  });
  res.status(201);
  return { comment: { ...comment, author: req.user, children: [] } };
}

async function toggleCommentLike(req) {
  const commentId = toId(req.params.commentId);
  return await tx(async (db) => {
    const c = await db.get('SELECT id, author_id, post_id FROM post_comments WHERE id = ?', [commentId]);
    if (!c) throw notFound('Комментарий не найден');

    const removed = await db.run('DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?', [req.user.id, commentId]);
    const liked = removed.changes === 0;
    if (liked) await db.run('INSERT INTO comment_likes (user_id, comment_id) VALUES (?, ?)', [req.user.id, commentId]);

    const delta = liked ? 1 : -1;
    await db.run('UPDATE post_comments SET likes_count = likes_count + ? WHERE id = ?', [delta, commentId]);

    if (c.author_id !== req.user.id) {
      const postTag = await db.get('SELECT tag_id FROM post_tags WHERE post_id = ? ORDER BY tag_id LIMIT 1', [c.post_id]);
      if (postTag) {
        await db.run(`
          INSERT INTO tag_reputation (user_id, tag_id, score, updated_at)
          VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
          ON CONFLICT(user_id, tag_id) DO UPDATE SET score = score + ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        `, [c.author_id, postTag.tag_id, delta, delta]);
      }
      if (liked) await notify(db, { userId: c.author_id, type: 'like', actorId: req.user.id, commentId });
    }

    const { likes_count } = await db.get('SELECT likes_count FROM post_comments WHERE id = ?', [commentId]);
    return { comment_id: commentId, liked, likes_count };
  });
}

async function markSolution(req) {
  const commentId = toId(req.params.commentId);
  return await tx(async (db) => {
    const c = await db.get('SELECT id, post_id, is_solution FROM post_comments WHERE id = ?', [commentId]);
    if (!c) throw notFound('Комментарий не найден');
    const post = await db.get('SELECT author_id, post_type FROM posts WHERE id = ?', [c.post_id]);
    if (!post) throw notFound('Пост не найден');
    if ((post.post_type || 'note') !== 'post') throw badRequest('Решение доступно только для постов сообществ');
    if (post.author_id !== req.user.id) throw forbidden('Только автор поста может отметить решение');

    const next = c.is_solution ? 0 : 1;
    if (next) await db.run('UPDATE post_comments SET is_solution = 0 WHERE post_id = ?', [c.post_id]);
    await db.run('UPDATE post_comments SET is_solution = ? WHERE id = ?', [next, commentId]);
    return { comment_id: commentId, is_solution: !!next };
  });
}

async function toggleBookmark(req, res) {
  const id = toId(req.params.id);
  return await tx(async (db) => {
    const post = await db.get('SELECT id, repost_of_id FROM posts WHERE id = ?', [id]);
    if (!post) throw notFound('Пост не найден');
    const targetId = post.repost_of_id || post.id;
    const removed = await db.run('DELETE FROM bookmarks WHERE user_id = ? AND post_id = ?', [req.user.id, targetId]);
    const bookmarked = removed.changes === 0;
    if (bookmarked) await db.run('INSERT INTO bookmarks (user_id, post_id) VALUES (?, ?)', [req.user.id, targetId]);
    return { post_id: targetId, bookmarked };
  });
}

module.exports = {
  feed, getPost, createPost, editPost, deletePost,
  toggleLike, toggleRepost, toggleBookmark,
  addComment, toggleCommentLike, markSolution,
  listPosts,
};