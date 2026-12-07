import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api';
import type { User, Post } from '../types';
import PostCard from '../components/PostCard';

type ProfileData = User & {
  is_following?: boolean;
  karma?: number;
  followers_count?: number;
  following_count?: number;
  posts_count?: number;
};

export default function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const userId = Number(id);

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState<'posts' | 'bookmarks'>('posts');
  const [bookmarks, setBookmarks] = useState<Post[]>([]);

  // Выносим loadData наверх и оборачиваем в useCallback
  const loadData = useCallback(async () => {
    try {
      const [profileData, meData] = await Promise.all([
        api.users.getUser(userId),
        api.auth.me().catch(() => null),
      ]);
      setProfile(profileData.user);
      setPosts(profileData.posts.items);
      if (meData) setMe(meData.user);
    } catch (err: any) {
      setError(err.message || 'Пользователь не найден');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFollow = async () => {
    try {
      const res = await api.users.toggleFollow(userId);
      setProfile(prev =>
        prev
          ? { ...prev, is_following: res.following, followers_count: res.followers_count }
          : prev
      );
    } catch (err: any) {
      alert(err.message);
    }
  };
  const loadBookmarks = async () => {
    try {
      const data = await api.users.getBookmarks();
      setBookmarks(data.items);
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    if (me?.id === userId && activeTab === 'bookmarks') {
      loadBookmarks();
    }
  }, [me, userId, activeTab]);

  if (loading) return <div style={{ padding: '20px' }}>Загрузка профиля...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;
  if (!profile) return null;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>

      {/* Карточка профиля */}
      <div style={{ background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt="avatar"
                style={{ width: '60px', height: '60px', borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '50%',
                  background: '#1da1f2',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '28px',
                }}
              >
                {(profile.display_name || '?').charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h2 style={{ margin: '0 0 5px 0' }}>{profile.display_name}</h2>
              <div style={{ color: '#657786' }}>@{profile.username}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            {me && me.id === profile.id && (
              <Link 
                to="/profile/edit"
                style={{ padding: '8px 15px', background: '#fff', color: '#14171a', border: '1px solid #ccc', borderRadius: '20px', textDecoration: 'none', fontWeight: 'bold' }}
              >
                Редактировать профиль
              </Link>
            )}

            {me && me.id !== profile.id && (
              <>
                <button
                  onClick={handleFollow}
                  style={{
                    padding: '8px 15px',
                    background: profile.is_following ? '#e1e8ed' : '#1da1f2',
                    color: profile.is_following ? '#14171a' : '#fff',
                    border: 'none',
                    borderRadius: '20px',
                    cursor: 'pointer',
                    fontWeight: 'bold',
                  }}
                >
                  {profile.is_following ? 'Отписаться' : 'Подписаться'}
                </button>
                
                <Link 
                  to={`/messages/${profile.id}`} 
                  style={{ padding: '8px 15px', background: '#fff', color: '#1da1f2', border: '1px solid #1da1f2', borderRadius: '20px', textDecoration: 'none', fontWeight: 'bold', display: 'inline-block' }}
                >
                  Написать
                </Link>
              </>
            )}
          </div>
        </div>

        <p style={{ marginTop: '15px', whiteSpace: 'pre-wrap' }}>
          {profile.bio || 'Био пока нет...'}
        </p>

        <div style={{ display: 'flex', gap: '20px', marginTop: '20px', color: '#657786' }}>
          <div><b>{profile.karma}</b> карма</div>
          <div><b>{profile.followers_count}</b> подписчиков</div>
          <div><b>{profile.following_count}</b> подписок</div>
          <div><b>{profile.posts_count}</b> постов</div>
        </div>
      </div>

            {/* Вкладки (только для своего профиля) */}
      {me?.id === profile.id ? (
        <div style={{ display: 'flex', borderBottom: '1px solid #e1e8ed', marginBottom: '20px' }}>
          <button 
            onClick={() => setActiveTab('posts')} 
            style={{ padding: '15px 20px', background: 'none', border: 'none', borderBottom: activeTab === 'posts' ? '3px solid #1da1f2' : '3px solid transparent', color: activeTab === 'posts' ? '#1da1f2' : '#657786', fontWeight: 'bold', cursor: 'pointer', fontSize: '16px' }}
          >
            Посты
          </button>
          <button 
            onClick={() => setActiveTab('bookmarks')} 
            style={{ padding: '15px 20px', background: 'none', border: 'none', borderBottom: activeTab === 'bookmarks' ? '3px solid #1da1f2' : '3px solid transparent', color: activeTab === 'bookmarks' ? '#1da1f2' : '#657786', fontWeight: 'bold', cursor: 'pointer', fontSize: '16px' }}
          >
            Закладки
          </button>
        </div>
      ) : (
        <h3>Посты {profile.display_name}</h3>
      )}

      {/* Контент вкладок */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {activeTab === 'posts' ? (
          posts.length === 0 ? (
            <p>Пользователь еще не писал постов.</p>
          ) : (
            posts.map(post => (
              <PostCard 
                key={post.id} 
                post={post} 
                me={me} 
                onUpdate={(updated) => setPosts(posts.map(p => p.id === updated.id ? updated : p))} 
                onDelete={(deletedId) => setPosts(posts.filter(p => p.id !== deletedId))} 
                onReload={loadData} 
              />
            ))
          )
        ) : (
          bookmarks.length === 0 ? (
            <p>У вас пока нет сохраненных постов.</p>
          ) : (
            bookmarks.map(post => (
              <PostCard 
                key={post.id} 
                post={post} 
                me={me} 
                onUpdate={(updated) => setBookmarks(bookmarks.map(p => p.id === updated.id ? updated : p))} 
                onDelete={(deletedId) => setBookmarks(bookmarks.filter(p => p.id !== deletedId))} 
                onReload={loadBookmarks} 
              />
            ))
          )
        )}
      </div>
    </div>
  );
}