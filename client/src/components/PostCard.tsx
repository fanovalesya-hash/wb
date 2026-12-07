import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Post, User } from '../types';

interface Props {
  post: Post;
  me: User | null;
  onUpdate: (p: Post) => void;
  onDelete: (id: number) => void;
  onReload: () => void;
  isDetail?: boolean; 
  thread_count?: number;
}

export default function PostCard({ post, me, onUpdate, onDelete, onReload, isDetail = false, thread_count }: Props) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ urls: string[], index: number } | null>(null);

  const displayPost = post.type === 'repost' && post.original ? post.original : post;
  
  const isMyPost = me?.id === displayPost.author.id;
  const canModerate = me?.role === 'admin' || me?.role === 'mod';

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
    alert('Ссылка на пост скопирована!');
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

  return (
    <div style={{ border: '1px solid #e1e8ed', borderRadius: '8px', padding: '15px', background: '#fff', position: 'relative', marginBottom: '15px' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div>
          {post.type === 'repost' && (
            <div style={{ color: '#657786', fontSize: '12px', marginBottom: '5px' }}>🔁 Вы сделали репост</div>
          )}
          <Link to={`/profile/${displayPost.author.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <b>{displayPost.author.display_name}</b> <span style={{ color: '#657786' }}>@{displayPost.author.username}</span>
          </Link>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ color: '#657786', fontSize: '12px' }}>
            {new Date(displayPost.created_at).toLocaleString()}
          </div>
          
          {(isMyPost || canModerate) && (
            <div style={{ position: 'relative' }}>
              <button onClick={() => setIsMenuOpen(!isMenuOpen)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px', color: '#657786', padding: '0 5px' }}>⋯</button>
              
              {isMenuOpen && (
                <div style={{ position: 'absolute', right: 0, top: '100%', background: '#fff', border: '1px solid #e1e8ed', borderRadius: '4px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)', zIndex: 10, width: '150px' }}>
                  {isMyPost && (
                    <Link to={`/edit/${displayPost.id}`} style={{ display: 'block', padding: '10px', cursor: 'pointer', borderBottom: '1px solid #eee', textDecoration: 'none', color: 'inherit' }}>
                      Редактировать
                    </Link>
                  )}
                  <div onClick={handleDelete} style={{ padding: '10px', cursor: 'pointer', color: 'red' }}>Удалить</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isDetail ? (
        <p style={{ fontSize: '20px', whiteSpace: 'pre-wrap', margin: '0 0 15px 0' }}>{displayPost.text}</p>
      ) : (
        <Link to={`/post/${displayPost.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
          <p style={{ fontSize: '16px', margin: '0 0 10px 0', whiteSpace: 'pre-wrap' }}>{displayPost.text}</p>
        </Link>
      )}

      {/* БЛОК КАРТИНОК */}
      {displayPost.images && displayPost.images.length > 0 && (
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: displayPost.images.length === 1 ? '1fr' : '1fr 1fr', 
          gap: '5px', 
          marginBottom: '10px',
          borderRadius: '8px',
          overflow: 'hidden'
        }}>
          {displayPost.images.map((img, idx) => (
            <img 
              key={idx} 
              src={img} 
              alt="attachment" 
              onClick={() => setLightbox({ urls: displayPost.images, index: idx })}
              style={{ 
                width: '100%', 
                height: 'auto', 
                maxHeight: displayPost.images.length === 1 ? '400px' : '200px',
                objectFit: 'contain',
                backgroundColor: '#f5f8fa',
                border: '1px solid #e1e8ed',
                cursor: 'pointer'
              }} 
            />
          ))}
        </div>
      )}

      {/* Кнопка Показать ветку (вынесена из картинок) */}
      {!isDetail && (thread_count || 0) > 0 && (
        <div style={{ marginTop: '10px', marginBottom: '10px' }}>
          <Link to={`/post/${displayPost.id}`} style={{ color: '#1da1f2', textDecoration: 'none', fontSize: '14px', fontWeight: 'bold' }}>
            Показать ветку ({thread_count})
          </Link>
        </div>
      )}

            <div style={{ display: 'flex', gap: '20px', color: '#657786', fontSize: '14px', borderTop: (isDetail || (displayPost.images && displayPost.images.length > 0)) ? '1px solid #e1e8ed' : 'none', paddingTop: (isDetail || (displayPost.images && displayPost.images.length > 0)) ? '15px' : '0' }}>
        <button onClick={handleLike} style={{ background: 'none', border: 'none', cursor: 'pointer', color: displayPost.liked ? 'red' : '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          {displayPost.liked ? '❤️' : '🤍'} {displayPost.likes_count || 0}
        </button>

        <button onClick={handleRepost} style={{ background: 'none', border: 'none', cursor: 'pointer', color: displayPost.reposted ? 'green' : '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          🔁 {displayPost.reposts_count || 0}
        </button>

        <Link to={`/post/${displayPost.id}`} style={{ textDecoration: 'none', color: '#657786', display: 'flex', alignItems: 'center', gap: '5px' }}>
          💬 {displayPost.comments_count || 0}
        </Link>

        {/* НОВЫЕ КНОПКИ */}
        <button onClick={handleBookmark} style={{ background: 'none', border: 'none', cursor: 'pointer', color: displayPost.bookmarked ? '#1da1f2' : '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          {displayPost.bookmarked ? '🔖' : '📑'}
        </button>

        <button onClick={handleShare} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}>
          🔗
        </button>
      </div>

      {/* МОДАЛЬНОЕ ОКНО (ЛАЙТБОКС) ДЛЯ ПРОСМОТРА ФОТО */}
      {lightbox && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.9)', zIndex: 9999, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          <button onClick={() => setLightbox(null)} style={{ position: 'absolute', top: '20px', right: '20px', background: 'transparent', color: '#fff', border: 'none', fontSize: '30px', cursor: 'pointer' }}>×</button>
          
          <img src={lightbox.urls[lightbox.index]} alt="full" style={{ maxWidth: '90vw', maxHeight: '80vh', objectFit: 'contain' }} />
          
          {lightbox.urls.length > 1 && (
            <div style={{ display: 'flex', gap: '20px', marginTop: '20px' }}>
              <button 
                disabled={lightbox.index === 0} 
                onClick={(e) => { e.stopPropagation(); setLightbox({ ...lightbox, index: lightbox.index - 1 }) }}
                style={{ padding: '10px 20px', background: '#fff', border: 'none', borderRadius: '4px', cursor: lightbox.index === 0 ? 'not-allowed' : 'pointer', opacity: lightbox.index === 0 ? 0.5 : 1 }}
              >← Назад</button>
              
              <button 
                disabled={lightbox.index === lightbox.urls.length - 1} 
                onClick={(e) => { e.stopPropagation(); setLightbox({ ...lightbox, index: lightbox.index + 1 }) }}
                style={{ padding: '10px 20px', background: '#fff', border: 'none', borderRadius: '4px', cursor: lightbox.index === lightbox.urls.length - 1 ? 'not-allowed' : 'pointer', opacity: lightbox.index === lightbox.urls.length - 1 ? 0.5 : 1 }}
              >Вперед →</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}