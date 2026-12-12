import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { api } from '../api';
import type { User } from '../types';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  
  const [q, setQ] = useState(initialQ);
  const [sort, setSort] = useState<'relevance' | 'chrono'>('relevance');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const doSearch = async (query: string, sortBy: 'relevance' | 'chrono') => {
    if (!query.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.search.global({ q: query, sort: sortBy });
      setResults(data.items);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQ) doSearch(initialQ, sort);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ, sort]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) {
      setSearchParams({ q: q.trim() });
      if (q.trim() === initialQ) doSearch(q.trim(), sort);
    }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <form onSubmit={handleSearch} style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <input
          type="text" value={q} onChange={e => setQ(e.target.value)}
          placeholder="Искать посты, комментарии, сообщества..."
          style={{ flex: 1, padding: '12px 20px', borderRadius: '24px', border: '1px solid #e1e8ed', fontSize: '16px', outline: 'none' }}
        />
        <button type="submit" style={{ padding: '10px 24px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '24px', cursor: 'pointer', fontWeight: 'bold' }}>
          Найти
        </button>
      </form>

      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', borderBottom: '1px solid #e1e8ed' }}>
        <button onClick={() => setSort('relevance')} style={{ padding: '10px 0', background: 'none', border: 'none', borderBottom: sort === 'relevance' ? '3px solid #1da1f2' : '3px solid transparent', color: sort === 'relevance' ? '#1da1f2' : '#657786', fontWeight: 'bold', cursor: 'pointer' }}>
          По релевантности
        </button>
        <button onClick={() => setSort('chrono')} style={{ padding: '10px 0', background: 'none', border: 'none', borderBottom: sort === 'chrono' ? '3px solid #1da1f2' : '3px solid transparent', color: sort === 'chrono' ? '#1da1f2' : '#657786', fontWeight: 'bold', cursor: 'pointer' }}>
          По времени
        </button>
      </div>

      {error && <div style={{ color: 'red', marginBottom: '20px' }}>{error}</div>}
      
      {loading ? (
        <div style={{ textAlign: 'center', color: '#657786' }}>Поиск...</div>
      ) : results.length === 0 && initialQ ? (
        <div style={{ textAlign: 'center', color: '#657786', padding: '40px' }}>Ничего не найдено по запросу "{initialQ}"</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {results.map((r, i) => {
            if (r.kind === 'post') return (
              <div key={`p${r.id}`} style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed' }}>
                <div style={{ fontSize: '12px', color: '#1da1f2', marginBottom: '5px' }}>Пост {r.post_type === 'post' ? '· сообщество' : '· заметка'} · {new Date(r.created_at).toLocaleDateString()}</div>
                <Link to={`/post/${r.id}`} style={{ textDecoration: 'none', color: '#14171a' }}>
                  <h3 style={{ margin: '0 0 10px 0' }}>{r.title || r.snippet.slice(0, 50) + '...'}</h3>
                  {r.title && <p style={{ margin: 0, color: '#657786' }}>{r.snippet}</p>}
                </Link>
                <div style={{ marginTop: '10px', fontSize: '13px', color: '#657786' }}>
                  Автор: <Link to={`/profile/${r.author.id}`} style={{ color: '#14171a', fontWeight: 'bold' }}>{r.author.display_name}</Link>
                </div>
              </div>
            );
            if (r.kind === 'community') return (
              <div key={`c${r.id}`} style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed' }}>
                <div style={{ fontSize: '12px', color: '#1da1f2', marginBottom: '5px' }}>Сообщество</div>
                <Link to={`/communities/${r.id}`} style={{ textDecoration: 'none', color: '#14171a' }}>
                  <h3 style={{ margin: '0 0 10px 0', color: '#1da1f2' }}>#{r.name}</h3>
                  <p style={{ margin: 0, color: '#657786' }}>{r.description}</p>
                </Link>
              </div>
            );
            if (r.kind === 'user') return (
              <div key={`u${r.id}`} style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed' }}>
                <div style={{ fontSize: '12px', color: '#1da1f2', marginBottom: '5px' }}>Пользователь</div>
                <Link to={`/profile/${r.id}`} style={{ textDecoration: 'none', color: '#14171a', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ fontWeight: 'bold' }}>{r.author.display_name} <span style={{ fontWeight: 'normal', color: '#657786' }}>@{r.author.username}</span></div>
                </Link>
                {r.snippet && <p style={{ margin: '10px 0 0 0', color: '#657786', fontSize: '14px' }}>{r.snippet}</p>}
              </div>
            );
            if (r.kind === 'comment') return (
              <div key={`cm${r.id}`} style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed' }}>
                <div style={{ fontSize: '12px', color: '#1da1f2', marginBottom: '5px' }}>Комментарий · {new Date(r.created_at).toLocaleDateString()}</div>
                <Link to={`/post/${r.post_id}`} style={{ textDecoration: 'none', color: '#14171a' }}>
                  <p style={{ margin: '0 0 10px 0' }}>{r.snippet}</p>
                </Link>
                <div style={{ fontSize: '13px', color: '#657786' }}>
                  Автор: <Link to={`/profile/${r.author.id}`} style={{ color: '#14171a', fontWeight: 'bold' }}>{r.author.display_name}</Link>
                </div>
              </div>
            );
            return null;
          })}
        </div>
      )}
    </div>
  );
}