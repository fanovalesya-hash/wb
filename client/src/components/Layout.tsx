import React, { useEffect, useState, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { User } from '../types';
import { useSocket } from '../context/SocketContext';


type SearchItem =
  | { kind: 'post'; id: number; title: string | null; snippet: string; post_type: string }
  | { kind: 'comment'; id: number; post_id: number; snippet: string }
  | { kind: 'community'; id: number; name: string; description: string }
  | { kind: 'user'; id: number; author: User; snippet: string };

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [me, setMe] = useState<User | null>(null);
  const [banned, setBanned] = useState(false);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  

  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const socket = useSocket();

  // Загрузка пользователя + счётчиков
  useEffect(() => {
    api.auth.me()
      .then(data => {
        setMe(data.user);
        setBanned(!!(data.user as any).is_globally_banned);
        setUnreadNotif(data.unread_notifications ?? 0);
        setUnreadMsgs((data.unread_messages ?? 0) + (data.unread_system_messages ?? 0));
      })
      .catch(() => setMe(null));
  }, [location.pathname]);

  // Закрытие поиска по клику вне
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Debounced поиск
  useEffect(() => {
    if (!q.trim() || q.trim().length < 2) { setResults([]); return; }
    const timer = setTimeout(() => {
      api.search.global({ q: q.trim(), limit: 8 })
        .then(data => setResults(data.items as SearchItem[]))
        .catch(console.error);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  const handleLogout = async () => {
    await api.auth.logout();
    setMe(null);
    navigate('/login');
    window.location.reload();
  };

  const navStyle = (path: string) => ({
    padding: '10px 12px',
    textDecoration: 'none',
    color: location.pathname === path ? '#1da1f2' : '#657786',
    fontWeight: location.pathname === path ? 'bold' : 'normal',
    borderBottom: location.pathname === path ? '3px solid #1da1f2' : '3px solid transparent',
    position: 'relative' as const,
    display: 'inline-flex' as const,
    alignItems: 'center' as const,
    gap: '4px',
  });

  const badge = (n: number) => n > 0 ? (
    <span style={{
      background: '#1da1f2', color: '#fff', borderRadius: '10px',
      padding: '1px 6px', fontSize: '11px', fontWeight: 'bold'
    }}>{n > 99 ? '99+' : n}</span>
  ) : null;

  useEffect(() => {
    if (!socket) return;

    const handleNewNotif = () => setUnreadNotif(prev => prev + 1);
    const handleNewMsg = () => setUnreadMsgs(prev => prev + 1);

    socket.on('notification', handleNewNotif);
    socket.on('new_message', handleNewMsg);
    socket.on('system_message', handleNewMsg);

    return () => {
      socket.off('notification', handleNewNotif);
      socket.off('new_message', handleNewMsg);
      socket.off('system_message', handleNewMsg);
    };
  }, [socket]);

  return (
    <div style={{ fontFamily: 'sans-serif', background: '#f5f8fa', minHeight: '100vh' }}>
      <header style={{ background: '#fff', borderBottom: '1px solid #e1e8ed', padding: '0 20px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '52px', gap: '16px' }}>
          <nav style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
            <Link to="/" style={navStyle('/')}>Лента</Link>
            <Link to="/communities" style={navStyle('/communities')}>Сообщества</Link>
            {me && (
              <Link to="/notifications" style={navStyle('/notifications')}>
                Уведомления {badge(unreadNotif)}
              </Link>
            )}
            {me && (
              <Link to="/messages" style={navStyle('/messages')}>
                Сообщения {badge(unreadMsgs)}
              </Link>
            )}
            {me && (me.role === 'admin' || me.role === 'mod') && (
              <Link to="/admin" style={navStyle('/admin')}>Жалобы</Link>
            )}
            {me && me.role === 'admin' && (
              <Link to="/admin" style={navStyle('/admin')}>Управление</Link>
            )}
          </nav>

          <div ref={searchRef} style={{ position: 'relative', flex: 1, maxWidth: '380px' }}>
            <input
              type="text"
              placeholder="Поиск: посты, люди, сообщества..."
              value={q}
              onChange={e => { setQ(e.target.value); setShowResults(true); }}
              onFocus={() => setShowResults(true)}
              onKeyDown={e => {
                if (e.key === 'Enter' && q.trim()) {
                  setShowResults(false);
                  navigate(`/search?q=${encodeURIComponent(q.trim())}`);
                }
              }}
              style={{ width: '100%', padding: '8px 14px', borderRadius: '20px', border: '1px solid #e1e8ed', background: '#f5f8fa', boxSizing: 'border-box', fontSize: '14px' }}
            />
            {showResults && results.length > 0 && (
              <div style={{
                position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '4px',
                background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.1)', maxHeight: '400px', overflowY: 'auto', zIndex: 100,
              }}>
                {results.map((r, i) => {
                  if (r.kind === 'post') return (
                    <div key={`p${r.id}`} onClick={() => { navigate(`/post/${r.id}`); setShowResults(false); }}
                      style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #eee' }}>
                      <div style={{ fontSize: '12px', color: '#1da1f2' }}>Пост {r.post_type === 'post' ? '· сообщество' : '· заметка'}</div>
                      <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{r.title || r.snippet.slice(0, 60)}</div>
                      {r.title && <div style={{ color: '#657786', fontSize: '12px' }}>{r.snippet}</div>}
                    </div>
                  );
                  if (r.kind === 'community') return (
                    <div key={`c${r.id}`} onClick={() => { navigate(`/communities/${r.id}`); setShowResults(false); }}
                      style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #eee' }}>
                      <div style={{ fontSize: '12px', color: '#1da1f2' }}>Сообщество</div>
                      <div style={{ fontWeight: 'bold', fontSize: '14px' }}>#{r.name}</div>
                    </div>
                  );
                  if (r.kind === 'user') return (
                    <div key={`u${r.id}`} onClick={() => { navigate(`/profile/${r.id}`); setShowResults(false); }}
                      style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #eee' }}>
                      <div style={{ fontSize: '12px', color: '#1da1f2' }}>Пользователь</div>
                      <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{r.author.display_name} <span style={{ color: '#657786', fontWeight: 'normal' }}>@{r.author.username}</span></div>
                    </div>
                  );
                  return (
                    <div key={`cm${r.id}`} onClick={() => { navigate(`/post/${r.post_id}`); setShowResults(false); }}
                      style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #eee' }}>
                      <div style={{ fontSize: '12px', color: '#1da1f2' }}>Комментарий</div>
                      <div style={{ fontSize: '13px' }}>{r.snippet}</div>
                    </div>
                  );
                })}
                <div onClick={() => { setShowResults(false); navigate(`/search?q=${encodeURIComponent(q.trim())}`); }}
                  style={{ padding: '10px 14px', textAlign: 'center', color: '#1da1f2', cursor: 'pointer', fontWeight: 'bold' }}>
                  Все результаты →
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
            {me ? (
              <>
                <Link to={`/profile/${me.id}`} style={{ textDecoration: 'none', color: '#14171a', fontWeight: 'bold' }}>
                  {me.display_name}
                </Link>
                <button onClick={handleLogout}
                  style={{ padding: '5px 10px', background: '#ff4d4d', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                  Выйти
                </button>
              </>
            ) : (
              <Link to="/login" style={{ color: '#1da1f2', textDecoration: 'none', fontWeight: 'bold' }}>Войти</Link>
            )}
          </div>
        </div>
        {banned && (
          <div style={{ background: '#ffe0e0', color: '#900', padding: '8px 20px', textAlign: 'center', fontSize: '13px' }}>
            Вы забанены на платформе. Подайте <Link to="/appeals" style={{ color: '#900', fontWeight: 'bold' }}>апелляцию</Link>.
          </div>
        )}
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}