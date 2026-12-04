import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api';
import type { Category, Topic, User } from '../types';

export default function CategoryPage() {
  const { id } = useParams<{ id: string }>();
  const categoryId = Number(id);

  const [category, setCategory] = useState<Category | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Стейты для создания темы
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const loadData = async () => {
    try {
      const [topicsData, meData] = await Promise.all([
        api.forum.topics(categoryId),
        api.auth.me().catch(() => null)
      ]);
      setCategory(topicsData.category);
      setTopics(topicsData.items);
      if (meData) setMe(meData.user);
    } catch (err: any) {
      setError(err.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [categoryId]);

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) return;
    
    try {
      await api.forum.createTopic({ category_id: categoryId, title: newTitle, body: newBody });
      setNewTitle('');
      setNewBody('');
      setIsCreating(false);
      loadData(); // Перезагружаем список тем
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading) return <div style={{ padding: '20px' }}>Загрузка...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <Link to="/forum" style={{ color: '#1da1f2', textDecoration: 'none', marginBottom: '10px', display: 'inline-block' }}>
        ← Назад к разделам
      </Link>
      
      <h2>Раздел: {category?.name}</h2>

      {/* Кнопка и форма создания темы */}
      {me && (
        <div style={{ margin: '20px 0', background: '#fff', padding: '15px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
          {!isCreating ? (
            <button onClick={() => setIsCreating(true)} style={{ padding: '10px 15px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
              + Создать новую тему
            </button>
          ) : (
            <form onSubmit={handleCreateTopic} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input 
                placeholder="Заголовок темы" 
                value={newTitle} 
                onChange={e => setNewTitle(e.target.value)} 
                required 
                style={{ padding: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
              />
              <textarea 
                placeholder="Текст темы..." 
                value={newBody} 
                onChange={e => setNewBody(e.target.value)} 
                required 
                rows={4}
                style={{ padding: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
              />
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="submit" style={{ padding: '8px 15px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Создать</button>
                <button type="button" onClick={() => setIsCreating(false)} style={{ padding: '8px 15px', background: '#ccc', color: '#333', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Отмена</button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Список тем */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {topics.length === 0 ? (
          <p>В этом разделе пока нет тем. Создайте первую!</p>
        ) : (
          topics.map(topic => (
            <div key={topic.id} style={{ background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', padding: '15px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Link to={`/forum/topic/${topic.id}`} style={{ textDecoration: 'none', color: '#1da1f2', fontSize: '18px', fontWeight: 'bold' }}>
                  {topic.is_pinned && '📌 '}
                  {topic.is_locked && '🔒 '}
                  {topic.title}
                </Link>
                <span style={{ fontSize: '12px', color: '#657786' }}>{new Date(topic.created_at).toLocaleDateString()}</span>
              </div>
              <p style={{ color: '#657786', fontSize: '14px', margin: '10px 0' }}>
                Автор: {topic.author.display_name} (@{topic.author.username})
              </p>
              <div style={{ fontSize: '14px', color: '#657786' }}>
                Ответов: {topic.replies_count}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}