import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Post, User } from '../types';
import PostCard from '../components/PostCard';

type Scope = 'all' | 'following';
type Filter = 'all' | 'notes' | 'community';

export default function FeedPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [filter, setFilter] = useState<Filter>('all');
  const [cursor, setCursor] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const loadData = async (reset = true) => {
    setLoading(true);
    setError('');
    try {
      const [feedData, meData] = await Promise.all([
        api.posts.feed({
          scope,
          filter: filter === 'all' ? undefined : filter,
          cursor: reset ? undefined : cursor || undefined,
          limit: 20,
        }),
        reset ? api.auth.me().catch(() => null) : Promise.resolve(null),
      ]);
      if (reset) {
        setPosts(feedData.items);
        if (meData) setMe(meData.user);
      } else {
        setPosts(prev => [...prev, ...feedData.items]);
      }
      setCursor(feedData.next_cursor);
      setHasMore(!!feedData.next_cursor);
    } catch (err: any) {
      setError(err.message || 'Ошибка загрузки ленты');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(true); /* eslint-disable-next-line */ }, [scope, filter]);

  const handleUpdatePost = (updated: Post) => {
    setPosts(posts.map(p => p.id === updated.id ? updated : p));
  };
  const handleDeletePost = (id: number) => {
    setPosts(posts.filter(p => p.id !== id));
  };

  const tabStyle = (active: boolean) => ({
    padding: '12px 20px',
    background: 'none',
    border: 'none',
    borderBottom: active ? '3px solid #1da1f2' : '3px solid transparent',
    color: active ? '#1da1f2' : '#657786',
    fontWeight: 'bold' as const,
    cursor: 'pointer',
    fontSize: '15px',
  });

  const chipStyle = (active: boolean) => ({
    padding: '6px 14px',
    border: '1px solid ' + (active ? '#1da1f2' : '#e1e8ed'),
    background: active ? '#e8f5fd' : '#fff',
    color: active ? '#1da1f2' : '#657786',
    borderRadius: '16px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: active ? 'bold' : 'normal' as const,
  });

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', padding: '0 20px 20px', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', borderBottom: '1px solid #e1e8ed', marginBottom: '15px', background: '#fff', position: 'sticky', top: 0, zIndex: 5 }}>
        <button onClick={() => setScope('following')} style={tabStyle(scope === 'following')} disabled={!me}>
          Подписки
        </button>
        <button onClick={() => setScope('all')} style={tabStyle(scope === 'all')}>
          Всё
        </button>
      </div>

      {scope === 'all' && (
        <div style={{ display: 'flex', gap: '8px', marginBottom: '15px', flexWrap: 'wrap' }}>
          <button onClick={() => setFilter('all')} style={chipStyle(filter === 'all')}>Всё</button>
          <button onClick={() => setFilter('notes')} style={chipStyle(filter === 'notes')}>Только заметки</button>
          <button onClick={() => setFilter('community')} style={chipStyle(filter === 'community')}>Только из сообществ</button>
        </div>
      )}

      {me && (
        <Link to="/compose" style={{ display: 'block', textDecoration: 'none', marginBottom: '20px' }}>
          <div style={{ padding: '15px', background: '#fff', borderRadius: '24px', border: '1px solid #e1e8ed', color: '#657786', fontSize: '17px' }}>
            Что происходит?
          </div>
        </Link>
      )}

      {error && <div style={{ color: 'red', padding: '10px', marginBottom: '10px' }}>{error}</div>}

      {loading && posts.length === 0 ? (
        <div style={{ padding: '40px', textAlign: 'center', color: '#657786' }}>Загрузка...</div>
      ) : posts.length === 0 ? (
        <div style={{ padding: '40px', textAlign: 'center', color: '#657786', background: '#fff', borderRadius: '8px' }}>
          {scope === 'following'
            ? 'Здесь появятся посты людей и сообществ, на которые вы подписаны.'
            : 'Пока пусто. Напишите первый пост!'}
        </div>
      ) : (
        <div>
          {posts.map(post => (
            <PostCard
              key={post.id}
              post={post}
              me={me}
              onUpdate={handleUpdatePost}
              onDelete={handleDeletePost}
              onReload={() => loadData(true)}
            />
          ))}
          {hasMore && (
            <button
              onClick={() => loadData(false)}
              disabled={loading}
              style={{ width: '100%', padding: '12px', background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', cursor: loading ? 'wait' : 'pointer', color: '#1da1f2', fontWeight: 'bold', marginTop: '10px' }}
            >
              {loading ? 'Загрузка...' : 'Показать ещё'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}