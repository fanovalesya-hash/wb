import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { User } from '../types';

export default function EditProfilePage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<User | null>(null);
  const [form, setForm] = useState({ display_name: '', bio: '', avatar_url: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.auth.me()
      .then(data => {
        setMe(data.user);
        setForm({
          display_name: data.user.display_name,
          bio: data.user.bio || '',
          avatar_url: data.user.avatar_url || ''
        });
      })
      .catch(() => navigate('/login')) // Если не авторизован, кидаем на логин
      .finally(() => setLoading(false));
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      await api.users.updateMe(form);
      navigate(`/profile/${me?.id}`); // Возвращаемся в профиль
    } catch (err: any) {
      setError(err.message || 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ padding: '20px' }}>Загрузка...</div>;

  return (
    <div style={{ maxWidth: '600px', margin: '40px auto', padding: '20px', background: '#fff', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
      <h2 style={{ marginTop: 0 }}>Редактирование профиля</h2>
      
      {error && <div style={{ color: 'red', marginBottom: '15px' }}>{error}</div>}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>Отображаемое имя:</label>
          <input 
            value={form.display_name} 
            onChange={e => setForm({ ...form, display_name: e.target.value })} 
            required 
            maxLength={64}
            style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>Ссылка на аватарку (URL):</label>
          <input 
            value={form.avatar_url} 
            onChange={e => setForm({ ...form, avatar_url: e.target.value })} 
            placeholder="https://example.com/avatar.jpg"
            style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box' }}
          />
          <small style={{ color: '#657786' }}>Вставьте прямую ссылку на картинку из интернета.</small>
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>О себе (Био):</label>
          <textarea 
            value={form.bio} 
            onChange={e => setForm({ ...form, bio: e.target.value })} 
            rows={4}
            maxLength={300}
            style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
          <button type="submit" disabled={saving} style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
            {saving ? 'Сохранение...' : 'Сохранить изменения'}
          </button>
          <button type="button" onClick={() => navigate(-1)} style={{ padding: '10px 20px', background: '#e1e8ed', color: '#14171a', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
            Отмена
          </button>
        </div>
      </form>
    </div>
  );
}