import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Post, User, Comment } from '../types';

interface Props {
  post: Post;
  me: User | null;
  onUpdate: (p: Post) => void;
  onDelete: (id: number) => void;
  onReload: () => void;
  isDetail?: boolean;
  thread_count?: number;
}

function TopCommentBlock({ comment, postId }: { comment: Comment; postId: number }) {
  return (
    <Link to={`/post/${postId}`} style={{ textDecoration: 'none', color: 'inherit' }}>
      <div style={{ marginTop: '10px', marginBottom: '10px', padding: '10px 12px', background: '#f5f8fa', borderRadius: '8px', borderLeft: '3px solid #1da1f2' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
          <b>{comment.author.display_name}</b>
          <span style={{ color: '#657786', fontSize: '12px' }}>
            {comment.is_solution && '✅ Решение · '}
            ♥ {comment.likes_count || 0}
          </span>
        </div>
        <div style={{ fontSize: '14px', color: '#14171a', whiteSpace: 'pre-wrap' }}>
          {comment.text.length > 200 ? comment.text.slice(0, 200) + '...' : comment.text}
        </div>
      </div>
    </Link>
  );
}

export default function PostCard({ post, me, onUpdate, onDelete, onReload, isDetail = false, thread_count }: Props) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ urls: string[], index: number } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const displayPost = post.type === 'repost' && post.original ? post.original : post;

  const isMyPost = me?.id === displayPost.author.id;
  const canModerate = me?.role === 'admin' || me?.role === 'mod' || (me && !!(displayPost as any).is_keeper);

  const tags = (displayPost as any).tags as { id: number; name: string; is_community: boolean; community_id: number | null }[] | undefined;
  const topComment = (displayPost as any).top_comment as Comment | null | undefined;

  const handleLike = async () => {
    try {
      const res = await api.posts.toggleLike(displayPost.id);
      if (post.type === 'repost' && post.original) {
        onUpdate({ ...post, original: { ...post.original, liked: res.liked, likes_count: res.likes_count } });
      } else {
        onUpdate({ ...post, liked: res.liked, likes_count: res.likes_count });
      }
    } catch (err: any) { alert(err.message); }
  };

  const handleRepost = async () => {
    try {
      await api.posts.toggleRepost(displayPost.id);
      onReload();
    } catch (err: any) { alert(err.message); }
  };

  const handleDelete = async () => {
    if (!window.confirm('Удалить пост?')) return;
    try {
      await api.posts.delete(post.id);
      onDelete(post.id);
    } catch (err: any) { alert(err.message); }
  };

  const handleShare = () => {
    const url = `${window.location.origin}/post/${displayPost.id}`;
    navigator.clipboard.writeText(url);
    alert('Ссылка скопирована!');
  };

  const handleBookmark = async () => {
    try {
      const res = await api.posts.toggleBookmark(displayPost.id);
      if (post.type === 'repost' && post.original) {
        onUpdate({ ...post, original: { ...post.original, bookmarked: res.bookmarked } });
      } else {
        onUpdate({ ...post, bookmarked: res.bookmarked });
      }
    } catch (err: any) { alert(err.message); }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportReason.trim().length < 5) return;
    try {
      await api.moderation.createReport({
        target_type: 'post',
        target_id: displayPost.id,
        reason: reportReason.trim(),
      });
      setReportOpen(false);
      setReportReason('');
      alert('Жалоба отправлена');
    } catch (err: any) { alert(err.message); }
  };

  const isHidden = !!displayPost.is_hidden;

  return (
    <div style={{ border: '1px solid #e1e8ed', borderRadius: '12px', padding: '15px', background: '#fff', position: 'relative', marginBottom: '15px', opacity: isHidden ? 0.7 : 1 }}>
      {post.type === 'repost' && (
        <div style={{ color: '#657786', fontSize: '12px', marginBottom: '8px' }}>🔁 Репост</div>
      )}

      {isHidden && (
        <div style={{ background: '#fff3cd', color: '#856404', padding: '8px', borderRadius: '6px', fontSize: '13px', marginBottom: '10px' }}>
          ⚠️ Пост скрыт модератором{displayPost.hidden_reason ? `: ${displayPost.hidden_reason}` : ''}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
        <Link to={`/profile/${displayPost.author.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
          <b>{displayPost.author.display_name}</b> <span style={{ color: '#657786' }}>@{displayPost.author.username}</span>
          {displayPost.author.role === 'admin' && <span title="Админ" style={{ marginLeft: '6px' }}>⚙️</span>}
          {displayPost.author.role === 'mod' && <span title="Модер" style={{ marginLeft: '6px' }}>⭐</span>}
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ color: '#657786', fontSize: '12px' }}>
            {new Date(displayPost.created_at).toLocaleString()}
          </div>
          <div style={{ position: 'relative' }}>
            <button onClick={() => setIsMenuOpen(!isMenuOpen)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px', color: '#657786', padding: '0 5px' }}>
              ⋯
            </button>
            {isMenuOpen && (
              <div style={{ position: 'absolute', right: 0, top: '100%', background: '#fff', border: '1px solid #e1e8ed', borderRadius: '6px', boxShadow: '0 2px 8px rgba(0,0,0,0.12)', zIndex: 10, width: '180px' }}>
                {isMyPost && (
                  <Link to={`/edit/${displayPost.id}`}
                    style={{ display: 'block', padding: '10px', borderBottom: '1px solid #eee', textDecoration: 'none', color: 'inherit' }}>
                    Редактировать
                  </Link>
                )}
                {(isMyPost || canModerate) && (
                  <div onClick={handleDelete} style={{ padding: '10px', cursor: 'pointer', color: 'red', borderBottom: '1px solid #eee' }}>
                    Удалить
                  </div>
                )}
                {me && !isMyPost && (
                  <div onClick={() => { setIsMenuOpen(false); setReportOpen(true); }} style={{ padding: '10px', cursor: 'pointer' }}>
                    🚩 Пожаловаться
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Заголовок */}
      {displayPost.title && (
        isDetail ? (
          <h2 style={{ margin: '0 0 12px 0', fontSize: '22px' }}>{displayPost.title}</h2>
        ) : (
          <Link to={`/post/${displayPost.id}`} style={{ textDecoration: 'none', color: '#14171a' }}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '18px' }}>{displayPost.title}</h3>
          </Link>
        )
      )}

      {/* Текст */}
      {isDetail ? (
        <p style={{ fontSize: '16px', whiteSpace: 'pre-wrap', margin: '0 0 15px 0', lineHeight: 1.5 }}>{displayPost.text}</p>
      ) : (
        <Link to={`/post/${displayPost.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
          <p style={{ fontSize: '15px', margin: '0 0 10px 0', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
            {displayPost.text && displayPost.text.length > 500
              ? displayPost.text.slice(0, 500) + '...'
              : displayPost.text}
          </p>
        </Link>
      )}

      {/* Теги */}
      {tags && tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
          {tags.map(t => t.is_community && t.community_id ? (
            <Link key={t.id} to={`/communities/${t.community_id}`}
              style={{ padding: '3px 10px', background: '#e8f5fd', color: '#1da1f2', borderRadius: '12px', fontSize: '12px', textDecoration: 'none', fontWeight: 'bold' }}>
              #{t.name}
            </Link>
          ) : (
            <span key={t.id} style={{ padding: '3px 10px', background: '#f0f0f0', color: '#657786', borderRadius: '12px', fontSize: '12px' }}>
              #{t.name}
            </span>
          ))}
        </div>
      )}

      {/* Картинки */}
      {displayPost.images && displayPost.images.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: displayPost.images.length === 1 ? '1fr' : '1fr 1fr',
          gap: '5px', marginBottom: '10px', borderRadius: '8px', overflow: 'hidden'
        }}>
          {displayPost.images.map((img, idx) => (
            <img key={idx} src={img} alt="attachment"
              onClick={() => setLightbox({ urls: displayPost.images, index: idx })}
              style={{
                width: '100%', height: 'auto',
                maxHeight: displayPost.images.length === 1 ? '400px' : '200px',
                objectFit: 'contain', backgroundColor: '#f5f8fa',
                border: '1px solid #e1e8ed', cursor: 'pointer'
              }}
            />
          ))}
        </div>
      )}

      {/* Ветка заметки */}
      {!isDetail && displayPost.post_type === 'note' && (thread_count || 0) > 0 && (
        <div style={{ marginBottom: '10px' }}>
          <Link to={`/post/${displayPost.id}`} style={{ color: '#1da1f2', textDecoration: 'none', fontSize: '14px', fontWeight: 'bold' }}>
            Показать ветку ({thread_count})
          </Link>
        </div>
      )}

      {/* Топ-коммент */}
      {!isDetail && topComment && (
        <TopCommentBlock comment={topComment} postId={displayPost.id} />
      )}

      {/* Кнопки */}
      <div style={{ display: 'flex', gap: '22px', color: '#657786', fontSize: '14px', borderTop: '1px solid #e1e8ed', paddingTop: '12px', marginTop: '8px' }}>
        <button onClick={handleLike}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: displayPost.liked ? 'red' : '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          {displayPost.liked ? '❤️' : '🤍'} {displayPost.likes_count || 0}
        </button>

        <button onClick={handleRepost}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: displayPost.reposted ? 'green' : '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          🔁 {displayPost.reposts_count || 0}
        </button>

        <Link to={`/post/${displayPost.id}`}
          style={{ textDecoration: 'none', color: '#657786', display: 'flex', alignItems: 'center', gap: '5px' }}>
          💬 {displayPost.comments_count || 0}
        </Link>

        <button onClick={handleBookmark}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: displayPost.bookmarked ? '#1da1f2' : '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          {displayPost.bookmarked ? '🔖' : '📑'}
        </button>

        <button onClick={handleShare}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          🔗
        </button>
      </div>

      {/* Лайтбокс */}
      {lightbox && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.9)', zIndex: 9999, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          <button onClick={() => setLightbox(null)}
            style={{ position: 'absolute', top: '20px', right: '20px', background: 'transparent', color: '#fff', border: 'none', fontSize: '30px', cursor: 'pointer' }}>
            ×
          </button>
          <img src={lightbox.urls[lightbox.index]} alt="full" style={{ maxWidth: '90vw', maxHeight: '80vh', objectFit: 'contain' }} />
          {lightbox.urls.length > 1 && (
            <div style={{ display: 'flex', gap: '20px', marginTop: '20px' }}>
              <button disabled={lightbox.index === 0}
                onClick={(e) => { e.stopPropagation(); setLightbox({ ...lightbox, index: lightbox.index - 1 }); }}
                style={{ padding: '10px 20px', background: '#fff', border: 'none', borderRadius: '4px', cursor: lightbox.index === 0 ? 'not-allowed' : 'pointer', opacity: lightbox.index === 0 ? 0.5 : 1 }}>
                ← Назад
              </button>
              <button disabled={lightbox.index === lightbox.urls.length - 1}
                onClick={(e) => { e.stopPropagation(); setLightbox({ ...lightbox, index: lightbox.index + 1 }); }}
                style={{ padding: '10px 20px', background: '#fff', border: 'none', borderRadius: '4px', cursor: lightbox.index === lightbox.urls.length - 1 ? 'not-allowed' : 'pointer', opacity: lightbox.index === lightbox.urls.length - 1 ? 0.5 : 1 }}>
                Вперед →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Модалка жалобы */}
      {reportOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <form onSubmit={handleReport} style={{ background: '#fff', padding: '20px', borderRadius: '8px', width: '400px', maxWidth: '90vw' }}>
            <h3 style={{ marginTop: 0 }}>Пожаловаться на пост</h3>
            <textarea value={reportReason} onChange={e => setReportReason(e.target.value)}
              placeholder="Опишите причину (минимум 5 символов)..."
              rows={4} style={{ width: '100%', padding: '8px', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box', marginBottom: '10px' }} />
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setReportOpen(false)}
                style={{ padding: '8px 14px', background: '#ccc', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                Отмена
              </button>
              <button type="submit" disabled={reportReason.trim().length < 5}
                style={{ padding: '8px 14px', background: '#ff4d4d', color: '#fff', border: 'none', borderRadius: '4px', cursor: reportReason.trim().length < 5 ? 'not-allowed' : 'pointer', opacity: reportReason.trim().length < 5 ? 0.5 : 1 }}>
                Отправить
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}