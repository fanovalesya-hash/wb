import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import type { Tag } from '../types';

export default function CreatePostPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const replyToId = searchParams.get('reply_to') ? Number(searchParams.get('reply_to')) : null;

  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [suggestedTags, setSuggestedTags] = useState<Tag[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  
  const tagInputRef = useRef<HTMLInputElement>(null);

  const isCommunityPost = tags.length > 0;
  const maxLength = isCommunityPost ? 40000 : 400;

  // Поиск тегов
  useEffect(() => {
    if (!tagInput.trim()) {
      setSuggestedTags([]);
      return;
    }
    const timer = setTimeout(() => {
      api.tags.list({ q: tagInput.trim(), limit: 5 })
        .then(res => setSuggestedTags(res.items.filter(t => !tags.includes(t.name))))
        .catch(console.error);
    }, 300);
    return () => clearTimeout(timer);
  }, [tagInput, tags]);

  const addTag = (tagName: string) => {
    const clean = tagName.trim().replace(/^#/, '').slice(0, 64);
    if (clean && !tags.includes(clean) && tags.length < 10) {
      setTags([...tags, clean]);
    }
    setTagInput('');
    setShowSuggestions(false);
    tagInputRef.current?.focus();
  };

  const removeTag = (tagName: string) => {
    setTags(tags.filter(t => t !== tagName));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    if (images.length + e.target.files.length > 4) {
      alert('Максимум 4 картинки');
      return;
    }
    setUploading(true);
    try {
      const res = await api.posts.uploadImages(e.target.files);
      setImages([...images, ...res.urls]);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCommunityPost && !title.trim()) {
      setError('Для поста в сообщество нужен заголовок');
      return;
    }
    if (!text.trim() && images.length === 0) {
      setError('Пост не может быть пустым');
      return;
    }

    setPosting(true);
    setError('');

    try {
      const { post } = await api.posts.create({
        text,
        title: isCommunityPost ? title : undefined,
        tags: isCommunityPost ? tags : undefined,
        images,
        reply_to_post_id: replyToId,
      });
      
      if (replyToId) {
        navigate(`/post/${post.id}`);
      } else {
        navigate('/');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  };

  const charCount = text.length;
  const isOverLimit = charCount > maxLength;

  return (
    <div style={{ maxWidth: '600px', margin: '20px auto', padding: '20px', background: '#fff', borderRadius: '12px', border: '1px solid #e1e8ed' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ margin: 0 }}>{replyToId ? 'Ответ в ветку' : 'Новый пост'}</h2>
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#657786' }}>×</button>
      </div>

      {error && <div style={{ color: 'red', marginBottom: '15px', padding: '10px', background: '#fff3f3', borderRadius: '6px' }}>{error}</div>}

      <form onSubmit={handleSubmit}>
        {/* ТЕГИ */}
        {!replyToId && (
          <div style={{ marginBottom: '15px', position: 'relative' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', minHeight: '32px' }}>
              {tags.map(t => (
                <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#e8f5fd', color: '#1da1f2', padding: '4px 10px', borderRadius: '14px', fontSize: '13px', fontWeight: 'bold' }}>
                  #{t}
                  <span onClick={() => removeTag(t)} style={{ cursor: 'pointer', fontSize: '16px', lineHeight: 1 }}>×</span>
                </span>
              ))}
              {tags.length < 10 && (
                <input
                  ref={tagInputRef}
                  value={tagInput}
                  onChange={e => { setTagInput(e.target.value); setShowSuggestions(true); }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addTag(tagInput);
                    }
                  }}
                  placeholder={tags.length === 0 ? "Добавить теги (нажмите Enter)..." : "Ещё тег..."}
                  style={{ border: 'none', outline: 'none', background: 'transparent', color: '#657786', fontSize: '14px', flex: 1, minWidth: '150px' }}
                />
              )}
            </div>
            {showSuggestions && suggestedTags.length > 0 && (
              <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: '5px', background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', zIndex: 10, width: '100%' }}>
                {suggestedTags.map(st => (
                  <div key={st.id} onClick={() => addTag(st.name)} style={{ padding: '10px', cursor: 'pointer', borderBottom: '1px solid #eee' }}>
                    #{st.name} {st.is_community && <span style={{ fontSize: '11px', color: '#1da1f2' }}>(сообщество)</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ЗАГОЛОВОК (только для постов с тегами) */}
        {isCommunityPost && (
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Заголовок поста"
            maxLength={250}
            style={{ width: '100%', padding: '10px 0', fontSize: '22px', fontWeight: 'bold', border: 'none', borderBottom: '1px solid #e1e8ed', outline: 'none', marginBottom: '15px', boxSizing: 'border-box' }}
          />
        )}

        {/* ТЕКСТ */}
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={replyToId ? "Добавить продолжение..." : (isCommunityPost ? "Текст поста..." : "Что происходит?")}
          rows={isCommunityPost ? 10 : 5}
          style={{ width: '100%', padding: '10px 0', fontSize: '16px', border: 'none', outline: 'none', resize: 'none', boxSizing: 'border-box', minHeight: '120px' }}
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '10px 0', fontSize: '13px', color: isOverLimit ? 'red' : '#657786' }}>
          <span>Лимит: {isCommunityPost ? '40 000' : '400'} символов</span>
          <span>{charCount} / {maxLength}</span>
        </div>

        {/* КАРТИНКИ */}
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
          <div>
            <label style={{ cursor: 'pointer', color: '#1da1f2', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              🖼️ <span style={{ fontSize: '14px' }}>Фото</span>
              <input type="file" multiple accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} disabled={uploading || images.length >= 4} />
            </label>
            {uploading && <span style={{ fontSize: '12px', color: '#657786' }}>Загрузка...</span>}
          </div>

          <button
            type="submit"
            disabled={posting || uploading || isOverLimit || (!text.trim() && images.length === 0) || (isCommunityPost && !title.trim())}
            style={{
              padding: '10px 24px',
              background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '24px',
              cursor: (posting || uploading || isOverLimit || (!text.trim() && images.length === 0) || (isCommunityPost && !title.trim())) ? 'not-allowed' : 'pointer',
              fontWeight: 'bold',
              opacity: (posting || uploading || isOverLimit || (!text.trim() && images.length === 0) || (isCommunityPost && !title.trim())) ? 0.5 : 1
            }}
          >
            {posting ? 'Отправка...' : (replyToId ? 'Ответить' : (isCommunityPost ? 'Опубликовать пост' : 'Опубликовать заметку'))}
          </button>
        </div>
      </form>
    </div>
  );
}