import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { Appeal } from '../types';

export default function AppealsPage() {
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Форма
  const [targetType, setTargetType] = useState<'user_ban' | 'post_ban'>('user_ban');
  const [targetId, setTargetId] = useState('');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      // Сервер вернёт только те апелляции, которые юзер может видеть (свои)
      const data = await api.moderation.listAppeals('pending');
      setAppeals(data.items);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || text.trim().length < 10) {
      alert('Опишите причину подробнее (минимум 10 символов)');
      return;
    }
    if (targetType === 'post_ban' && !targetId) {
      alert('Укажите ID поста');
      return;
    }

    setSubmitting(true);
    try {
      await api.moderation.createAppeal({
        target_type: targetType,
        target_id: targetType === 'post_ban' ? Number(targetId) : 0,
        text: text.trim(),
      });
      setText('');
      setTargetId('');
      loadData();
      alert('Апелляция отправлена на рассмотрение.');
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Загрузка...</div>;

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', padding: '20px' }}>
      <h2>Апелляции и поддержка</h2>
      {error && <div style={{ color: 'red', marginBottom: '15px' }}>{error}</div>}

      <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed', marginBottom: '20px' }}>
        <h3 style={{ marginTop: 0 }}>Подать апелляцию</h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>Что оспариваем?</label>
            <select value={targetType} onChange={e => setTargetType(e.target.value as any)} style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc' }}>
              <option value="user_ban">Блокировка аккаунта (бан)</option>
              <option value="post_ban">Скрытие поста</option>
            </select>
          </div>

          {targetType === 'post_ban' && (
            <div>
              <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>ID поста</label>
              <input value={targetId} onChange={e => setTargetId(e.target.value)} type="number" required placeholder="Например: 42" style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
            </div>
          )}

          <div>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>Объяснение</label>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={5} required placeholder="Почему вы считаете блокировку ошибочной?" style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
          </div>

          <button type="submit" disabled={submitting} style={{ padding: '12px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '24px', cursor: submitting ? 'wait' : 'pointer', fontWeight: 'bold' }}>
            {submitting ? 'Отправка...' : 'Отправить апелляцию'}
          </button>
        </form>
      </div>

      <h3>Мои апелляции на рассмотрении</h3>
      {appeals.length === 0 ? (
        <p style={{ color: '#657786' }}>У вас нет активных апелляций.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {appeals.map(a => (
            <div key={a.id} style={{ background: '#fff', padding: '15px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontWeight: 'bold' }}>{a.target_type === 'user_ban' ? 'Бан аккаунта' : `Скрытие поста #${a.target_id}`}</span>
                <span style={{ color: '#eab308', fontSize: '13px', fontWeight: 'bold' }}>Ожидает решения</span>
              </div>
              <p style={{ margin: 0, color: '#657786', fontSize: '14px' }}>{a.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}