import React, { useState } from 'react';
import { api, ApiRequestError } from '../api';

export default function LoginPage() {
  // В новой базе вход осуществляется по username или email, 
  // поэтому назовем стейт login, а не email
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Вызываем наш типизированный метод
      await api.auth.login({ login, password });
      
      // Если ошибки нет, значит кука установлена. 
      // Перезагружаем страницу, чтобы приложение подхватило авторизацию
      window.location.href = '/'; 
    } catch (err) {
      // Ловим ошибку от бэкенда (например, "Неверный логин или пароль")
      if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError('Ошибка соединения с сервером');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '400px', margin: '50px auto', padding: '20px' }}>
      <h2>Вход в систему</h2>
      
      {error && (
        <div style={{ color: 'red', marginBottom: '15px', padding: '10px', background: '#ffeeee', borderRadius: '4px' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '5px' }}>Логин или Email:</label>
          <input
            type="text"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            required
            style={{ width: '100%', padding: '8px', boxSizing: 'border-box' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '5px' }}>Пароль:</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{ width: '100%', padding: '8px', boxSizing: 'border-box' }}
          />
        </div>

        <button 
          type="submit" 
          disabled={loading}
          style={{ padding: '10px', background: '#007bff', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
        >
          {loading ? 'Вход...' : 'Войти'}
        </button>
      </form>
      <p style={{ marginTop: '20px', textAlign: 'center' }}>
        Нет аккаунта? <a href="/register" style={{ color: '#1da1f2', textDecoration: 'none' }}>Зарегистрироваться</a>
      </p>
    </div>
  );
}