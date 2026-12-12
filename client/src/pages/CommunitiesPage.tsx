import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Community } from '../types';

export default function CommunitiesPage() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async (search = '') => {
    setLoading(true);
    try {
      const data = await api.communities.list({ q: search || undefined });
      setCommunities(data.items);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadData(q.trim());
  };

  const toggleSubscribe = async (id: number, isSubscribed: boolean) => {
    try {
      if (isSubscribed) await api.communities.unsubscribe(id);
      else await api.communities.subscribe(id);
      setCommunities(prev => prev.map(c => c.id === id ? { ...c, is_subscribed: !isSubscribed } : c));
    } catch (err: any) { alert(err.message); }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <h2>Сообщества</h2>

      <form onSubmit={handleSearch} style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <input
          type="text"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Поиск сообществ..."
          style={{ flex: 1, padding: '10px 15px', borderRadius: '20px', border: '1px solid #e1e8ed', outline: 'none' }}
        />
        <button type="submit" style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}>
          Найти
        </button>
      </form>

      {error && <div style={{ color: 'red', marginBottom: '15px' }}>{error}</div>}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#657786' }}>Загрузка...</div>
      ) : communities.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#657786' }}>Сообщества не найдены</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {communities.map(c => (
            <div key={c.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '15px', background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed' }}>
              {c.avatar_url ? (
                <img src={c.avatar_url} alt="avatar" style={{ width: '60px', height: '60px', borderRadius: '50%', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: '#1da1f2', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>
                  #
                </div>
              )}
              
              <div style={{ flex: 1 }}>
                <Link to={`/communities/${c.id}`} style={{ textDecoration: 'none', color: '#14171a' }}>
                  <h3 style={{ margin: '0 0 5px 0', color: '#1da1f2' }}>#{c.tag_name}</h3>
                </Link>
                <p style={{ margin: '0 0 10px 0', color: '#657786', fontSize: '14px' }}>{c.description || 'Без описания'}</p>
                <div style={{ fontSize: '13px', color: '#657786', display: 'flex', gap: '15px' }}>
                  <span>{c.subscribers_count} подписчиков</span>
                  <span>{c.posts_count} постов</span>
                </div>
              </div>

              <button
                onClick={() => toggleSubscribe(c.id, c.is_subscribed)}
                style={{
                  padding: '8px 16px',
                  background: c.is_subscribed ? '#e1e8ed' : '#1da1f2',
                  color: c.is_subscribed ? '#14171a' : '#fff',
                  border: 'none',
                  borderRadius: '20px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                {c.is_subscribed ? 'Отписаться' : 'Подписаться'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}