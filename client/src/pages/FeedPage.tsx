import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { Post, User } from '../types';

export default function FeedPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Стейт для нового поста
  const [newPostText, setNewPostText] = useState('');

  const loadData = async () => {
    try {
      const [feedData, meData] = await Promise.all([
        api.posts.feed(),
        api.auth.me().catch(() => null)
      ]);
      setPosts(feedData.items);
      if (meData) setMe(meData.user);
    } catch (err: any) {
      setError(err.message || 'Ошибка загрузки ленты');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostText.trim()) return;

    try {
      const { post } = await api.posts.create(newPostText);
      // Добавляем новый пост в начало списка
      setPosts([post, ...posts]);
      setNewPostText(''); // Очищаем поле
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleLike = async (id: number) => {
    try {
      const res = await api.posts.toggleLike(id);
      // Обновляем лайки в локальном стейте
      setPosts(posts.map(p => {
        if (p.id === res.post_id) {
          return { ...p, liked: res.liked, likes_count: res.likes_count };
        }
        return p;
      }));
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleLogout = async () => {
    await api.auth.logout();
    setMe(null);
    // Перезагружаем страницу, чтобы сбросить все данные
    window.location.reload();
  };

  if (loading) return <div style={{ padding: '20px' }}>Загрузка ленты...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', padding: '20px', fontFamily: 'sans-serif' }}>
      
      {/* Шапка */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #ccc', paddingBottom: '10px' }}>
        <h2>Лента</h2>
        {me ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span>Вы: <b>{me.display_name}</b> | Карма: {me.karma}</span>
            <button onClick={handleLogout} style={{ cursor: 'pointer', padding: '5px 10px' }}>Выйти</button>
          </div>
        ) : (
          <div>Вы не авторизованы</div>
        )}
      </div>

      {/* Форма создания поста (только если авторизован) */}
      {me && (
        <form onSubmit={handleCreatePost} style={{ marginBottom: '20px', display: 'flex', gap: '10px' }}>
          <input
            type="text"
            value={newPostText}
            onChange={(e) => setNewPostText(e.target.value)}
            placeholder="Что происходит?"
            style={{ flex: 1, padding: '10px', borderRadius: '20px', border: '1px solid #ccc' }}
          />
          <button type="submit" style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer' }}>
            Отправить
          </button>
        </form>
      )}

      {/* Список постов */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
        {posts.map((post) => (
          <div key={post.id} style={{ border: '1px solid #e1e8ed', borderRadius: '8px', padding: '15px', background: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <div>
                <b>{post.author.display_name}</b> <span style={{ color: '#657786' }}>@{post.author.username}</span>
              </div>
              <div style={{ color: '#657786', fontSize: '12px' }}>
                {new Date(post.created_at).toLocaleString()}
              </div>
            </div>

            {/* Текст поста */}
            <p style={{ fontSize: '16px', margin: '0 0 10px 0' }}>{post.text}</p>

            {/* Кнопки действий */}
            <div style={{ display: 'flex', gap: '20px', color: '#657786', fontSize: '14px' }}>
              <button 
                onClick={() => handleLike(post.id)} 
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: post.liked ? 'red' : '#657786', display: 'flex', alignItems: 'center', gap: '5px', padding: 0 }}
              >
                {post.liked ? '❤️' : '🤍'} {post.likes_count || 0}
              </button>
              <span>🔁 {post.reposts_count || 0}</span>
              <span>💬 {post.comments_count || 0}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}