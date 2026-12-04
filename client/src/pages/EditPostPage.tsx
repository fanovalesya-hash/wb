import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';

export default function EditPostPage() {
  const { id } = useParams<{ id: string }>();
  const postId = Number(id);
  const navigate = useNavigate();

  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.posts.get(postId)
      .then(data => {
        setText(data.post.text || '');
        setImages(data.post.images || []);
      })
      .catch(() => navigate('/')); // Если пост не найден
  }, [postId, navigate]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    if (images.length + e.target.files.length > 4) { alert('Максимум 4 картинки'); return; }

    setUploading(true);
    try {
      const res = await api.posts.uploadImages(e.target.files);
      setImages([...images, ...res.urls]);
    } catch (err: any) { alert(err.message); } finally { setUploading(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && images.length === 0) return;

    setSaving(true);
    setError('');

    try {
      await api.posts.edit(postId, { text, images });
      navigate(-1); // Возвращаемся назад
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: '600px', margin: '20px auto', padding: '20px', background: '#fff', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ margin: 0 }}>Редактировать пост</h2>
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#657786' }}>×</button>
      </div>

      {error && <div style={{ color: 'red', marginBottom: '15px' }}>{error}</div>}

      <form onSubmit={handleSubmit}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          style={{ width: '100%', padding: '10px', fontSize: '18px', border: 'none', outline: 'none', resize: 'none', boxSizing: 'border-box' }}
        />

        {/* Превью картинок с кнопкой удаления */}
        {images.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: images.length === 1 ? '1fr' : '1fr 1fr', gap: '10px', marginBottom: '15px' }}>
            {images.map((img, idx) => (
              <div key={idx} style={{ position: 'relative' }}>
                <img src={img} alt="upload" style={{ width: '100%', height: '150px', objectFit: 'cover', borderRadius: '8px' }} />
                <button type="button" onClick={() => setImages(images.filter((_, i) => i !== idx))} style={{ position: 'absolute', top: '5px', right: '5px', background: 'rgba(0,0,0,0.5)', color: '#fff', border: 'none', borderRadius: '50%', width: '24px', height: '24px', cursor: 'pointer' }}>×</button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e1e8ed', paddingTop: '15px' }}>
          <label style={{ cursor: 'pointer', color: '#1da1f2', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            🖼️ <span style={{ fontSize: '14px' }}>Фото</span>
            <input type="file" multiple accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} disabled={uploading || images.length >= 4} />
          </label>
          <button 
            type="submit" 
            disabled={saving || uploading || (!text.trim() && images.length === 0)}
            style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold', opacity: (saving || uploading) ? 0.5 : 1 }}
          >
            {saving ? 'Сохранение...' : 'Сохранить'}
          </button>
        </div>
      </form>
    </div>
  );
}