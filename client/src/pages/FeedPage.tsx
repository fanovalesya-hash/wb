import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Post, User } from '../types';
import PostCard from '../components/PostCard';

export default function FeedPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  useEffect(() => { loadData(); }, []);

  const handleUpdatePost = (updatedPost: Post) => {
    setPosts(posts.map(p => p.id === updatedPost.id ? updatedPost : p));
  };

  const handleDeletePost = (id: number) => {
    setPosts(posts.filter(p => p.id !== id));
  };

  if (loading) return <div style={{ padding: '20px' }}>Загрузка ленты...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', padding: '20px', fontFamily: 'sans-serif' }}>
      <h2>Лента</h2>

      {/* Кнопка перехода на страницу создания поста */}
      {me && (
        <Link to="/compose" style={{ display: 'block', textDecoration: 'none', marginBottom: '20px' }}>
          <div style={{ padding: '15px', background: '#fff', borderRadius: '20px', border: '1px solid #e1e8ed', color: '#657786', fontSize: '18px' }}>
            Что происходит?
          </div>
        </Link>
      )}

      <div>
        {posts.map((post) => (
          <PostCard 
            key={post.id} 
            post={post} 
            me={me} 
            onUpdate={handleUpdatePost} 
            onDelete={handleDeletePost} 
            onReload={loadData} 
          />
        ))}
      </div>
    </div>
  );
}