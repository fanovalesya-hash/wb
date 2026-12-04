import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { User } from '../types';

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [me, setMe] = useState<User | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);

  useEffect(() => {
    // Загружаем данные пользователя при каждом переходе
    api.auth.me()
      .then(data => setMe(data.user))
      .catch(() => setMe(null));
  }, [location.pathname]);

    useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      api.users.search(searchQuery)
        .then(data => setSearchResults(data.items))
        .catch(console.error);
    }, 300); // Ждем 300мс после последнего нажатия клавиши
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleLogout = async () => {
    await api.auth.logout();
    setMe(null);
    navigate('/login');
    window.location.reload();
  };

  const navStyle = (path: string) => ({
    padding: '10px 15px',
    textDecoration: 'none',
    color: location.pathname === path ? '#1da1f2' : '#657786',
    fontWeight: location.pathname === path ? 'bold' : 'normal',
    borderBottom: location.pathname === path ? '3px solid #1da1f2' : '3px solid transparent'
  });

  return (
    <div style={{ fontFamily: 'sans-serif', background: '#f5f8fa', minHeight: '100vh' }}>
            {/* Шапка */}
      <header style={{ background: '#fff', borderBottom: '1px solid #e1e8ed', padding: '0 20px' }}>
        <div style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '50px', gap: '20px' }}>
          
          <nav style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
            <Link to="/" style={navStyle('/')}>Лента</Link>
            <Link to="/forum" style={navStyle('/forum')}>Форум</Link>
            {me && <Link to="/messages" style={navStyle('/messages')}>Сообщения</Link>}
          </nav>

          {/* Поиск */}
          <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
            <input 
              type="text" 
              placeholder="Поиск пользователей..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ width: '100%', padding: '8px 15px', borderRadius: '20px', border: '1px solid #e1e8ed', background: '#f5f8fa', boxSizing: 'border-box' }}
            />
            {/* ... (выпадающий список searchResults оставляем как был) ... */}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flexShrink: 0 }}>
            {me ? (
              <>
                <Link to={`/profile/${me.id}`} style={{ textDecoration: 'none', color: '#14171a', fontWeight: 'bold' }}>
                  {me.display_name}
                </Link>
                <button onClick={handleLogout} style={{ padding: '5px 10px', background: '#ff4d4d', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                  Выйти
                </button>
              </>
            ) : (
              <Link to="/login" style={{ color: '#1da1f2', textDecoration: 'none', fontWeight: 'bold' }}>Войти</Link>
            )}
          </div>
        </div>
      </header>
      {/* Контент текущей страницы */}
      <main>
        <Outlet />
      </main>
    </div>
  );
}