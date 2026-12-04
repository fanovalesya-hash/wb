import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Category } from '../types';

export default function ForumPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.forum.categories()
      .then(data => setCategories(data.items))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: '20px' }}>Загрузка форума...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <h2>Разделы форума</h2>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '20px' }}>
        {categories.map(cat => (
          <div key={cat.id} style={{ background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', padding: '20px' }}>
            <Link to={`/forum/category/${cat.id}`} style={{ textDecoration: 'none', color: '#14171a' }}>
              <h3 style={{ margin: '0 0 5px 0', color: '#1da1f2' }}>{cat.name}</h3>
            </Link>
            <p style={{ margin: '0', color: '#657786', fontSize: '14px' }}>{cat.description}</p>
            <div style={{ marginTop: '10px', fontSize: '12px', color: '#657786' }}>
              Тем: {cat.topics_count || 0}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}