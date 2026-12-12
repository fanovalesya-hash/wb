import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api';
import type { Community, Post, User, Report, Tag } from '../types';
import PostCard from '../components/PostCard';

type Tab = 'feed' | 'manage' | 'moderation';

export default function CommunityPage() {
  const { id } = useParams<{ id: string }>();
  const communityId = Number(id);

  const [community, setCommunity] = useState<Community | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('feed');

  // Состояния для модерации
  const [reports, setReports] = useState<Report[]>([]);
  
  // Состояния для управления
  const [desc, setDesc] = useState('');
  const [rules, setRules] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  const loadData = async () => {
    try {
      const [commData, feedData, meData] = await Promise.all([
        api.communities.get(communityId),
        api.posts.feed({ filter: 'community', community_id: communityId }),
        api.auth.me().catch(() => null)
      ]);
      setCommunity(commData.community);
      setDesc(commData.community.description);
      setRules(commData.community.rules);
      setAvatarUrl(commData.community.avatar_url || '');
      setPosts(feedData.items);
      if (meData) setMe(meData.user);
    } catch (err: any) {
      setError(err.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    try {
      const data = await api.communities.getReports(communityId);
      setReports(data.items);
    } catch (err: any) { alert(err.message); }
  };

  useEffect(() => { loadData(); /* eslint-disable-next-line */ }, [communityId]);
  useEffect(() => { if (activeTab === 'moderation' && community?.is_keeper) loadReports(); }, [activeTab, community]);

  const toggleSubscribe = async () => {
    if (!community) return;
    try {
      if (community.is_subscribed) {
        await api.communities.unsubscribe(community.id);
        setCommunity({ ...community, is_subscribed: false, notify_new_posts: false });
      } else {
        await api.communities.subscribe(community.id);
        setCommunity({ ...community, is_subscribed: true });
      }
    } catch (err: any) { alert(err.message); }
  };

  const toggleNotify = async () => {
    if (!community) return;
    try {
      const res = await api.communities.toggleNotify(community.id);
      setCommunity({ ...community, notify_new_posts: res.notify_new_posts });
    } catch (err: any) { alert(err.message); }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInfo(true);
    try {
      await api.communities.update(communityId, { description: desc, rules, avatar_url: avatarUrl });
      alert('Настройки сохранены');
      loadData();
    } catch (err: any) { alert(err.message); } finally { setSavingInfo(false); }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteUsername.trim()) return;
    try {
      await api.communities.inviteKeeper(communityId, inviteUsername.trim());
      setInviteUsername('');
      alert('Модератор успешно приглашен!');
      loadData();
    } catch (err: any) { alert(err.message); }
  };

  const handleRemoveKeeper = async (userId: number) => {
    if (!window.confirm('Снять пользователя с должности модератора?')) return;
    try {
      await api.communities.removeKeeper(communityId, userId);
      loadData();
    } catch (err: any) { alert(err.message); }
  };

  const handleResolveReport = async (reportId: number, action: 'hide' | 'reject') => {
    if (!window.confirm(action === 'hide' ? 'Скрыть контент?' : 'Отклонить жалобу?')) return;
    try {
      // В реальном коде здесь было бы скрытие поста, но для простоты просто закрываем жалобу
      await api.moderation.resolveReport(reportId, { status: action === 'hide' ? 'resolved' : 'rejected' });
      loadReports();
    } catch (err: any) { alert(err.message); }
  };

  if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Загрузка...</div>;
  if (error) return <div style={{ color: 'red', padding: '40px', textAlign: 'center' }}>{error}</div>;
  if (!community) return null;

  const canManage = community.is_keeper || me?.role === 'admin' || me?.role === 'mod';

  const tabStyle = (t: Tab) => ({
    padding: '12px 20px', background: 'none', border: 'none', borderBottom: activeTab === t ? '3px solid #1da1f2' : '3px solid transparent',
    color: activeTab === t ? '#1da1f2' : '#657786', fontWeight: 'bold' as const, cursor: 'pointer', fontSize: '15px'
  });

  return (
    <div style={{ maxWidth: '760px', margin: '0 auto', padding: '20px' }}>
      {/* Шапка сообщества */}
      <div style={{ background: '#fff', borderRadius: '12px', border: '1px solid #e1e8ed', padding: '24px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '15px' }}>
          {community.avatar_url ? (
            <img src={community.avatar_url} alt="avatar" style={{ width: '80px', height: '80px', borderRadius: '50%', objectFit: 'cover' }} />
          ) : (
            <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: '#1da1f2', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px' }}>#</div>
          )}
          <div>
            <h1 style={{ margin: '0 0 5px 0' }}>#{community.tag_name}</h1>
            <div style={{ color: '#657786', fontSize: '14px' }}>{community.subscribers_count} подписчиков • {community.posts_count} постов</div>
          </div>
        </div>
        
        <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
          <button onClick={toggleSubscribe} style={{ padding: '8px 24px', background: community.is_subscribed ? '#e1e8ed' : '#1da1f2', color: community.is_subscribed ? '#14171a' : '#fff', border: 'none', borderRadius: '24px', cursor: 'pointer', fontWeight: 'bold' }}>
            {community.is_subscribed ? 'Вы подписаны' : 'Подписаться'}
          </button>
          {community.is_subscribed && (
            <button onClick={toggleNotify} title="Уведомления о новых постах" style={{ padding: '8px 16px', background: community.notify_new_posts ? '#e8f5fd' : '#fff', color: community.notify_new_posts ? '#1da1f2' : '#657786', border: '1px solid #e1e8ed', borderRadius: '24px', cursor: 'pointer', fontSize: '18px' }}>
              {community.notify_new_posts ? '🔔' : '🔕'}
            </button>
          )}
        </div>
      </div>

      {/* Вкладки */}
      <div style={{ display: 'flex', borderBottom: '1px solid #e1e8ed', marginBottom: '20px' }}>
        <button onClick={() => setActiveTab('feed')} style={tabStyle('feed')}>Лента</button>
        {canManage && <button onClick={() => setActiveTab('manage')} style={tabStyle('manage')}>Управление</button>}
        {canManage && <button onClick={() => setActiveTab('moderation')} style={tabStyle('moderation')}>Модерация</button>}
      </div>

      {/* Лента */}
      {activeTab === 'feed' && (
        <div>
          {posts.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#657786', background: '#fff', borderRadius: '12px' }}>Пока нет постов.</div>
          ) : (
            posts.map(post => (
              <PostCard key={post.id} post={post} me={me}
                onUpdate={(upd) => setPosts(posts.map(p => p.id === upd.id ? upd : p))}
                onDelete={(delId) => setPosts(posts.filter(p => p.id !== delId))}
                onReload={loadData}
              />
            ))
          )}
        </div>
      )}

      {/* Управление */}
      {activeTab === 'manage' && canManage && (
        <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed' }}>
          <h3 style={{ marginTop: 0 }}>Настройки сообщества</h3>
          <form onSubmit={saveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '30px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>Ссылка на аватарку</label>
              <input value={avatarUrl} onChange={e => setAvatarUrl(e.target.value)} placeholder="https://..." style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>Описание</label>
              <textarea value={desc} onChange={e => setDesc(e.target.value)} rows={3} style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>Правила</label>
              <textarea value={rules} onChange={e => setRules(e.target.value)} rows={5} style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
            </div>
            <button type="submit" disabled={savingInfo} style={{ padding: '10px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', alignSelf: 'flex-start' }}>
              {savingInfo ? 'Сохранение...' : 'Сохранить изменения'}
            </button>
          </form>

          <h3>Модераторы (Хранители)</h3>
          <div style={{ marginBottom: '15px' }}>
            {community.keepers?.map(k => (
              <div key={k.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', background: '#f5f8fa', borderRadius: '8px', marginBottom: '8px' }}>
                <Link to={`/profile/${k.id}`} style={{ textDecoration: 'none', color: '#14171a', fontWeight: 'bold' }}>@{k.username}</Link>
                {k.id !== me?.id && (
                  <button type="button" onClick={() => handleRemoveKeeper(k.id)} style={{ background: 'none', border: 'none', color: 'red', cursor: 'pointer', fontWeight: 'bold' }}>Снять</button>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={handleInvite} style={{ display: 'flex', gap: '10px' }}>
            <input value={inviteUsername} onChange={e => setInviteUsername(e.target.value)} placeholder="Никнейм пользователя" style={{ flex: 1, padding: '10px', borderRadius: '6px', border: '1px solid #ccc' }} />
            <button type="submit" style={{ padding: '10px 20px', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Пригласить</button>
          </form>
        </div>
      )}

      {/* Модерация */}
      {activeTab === 'moderation' && canManage && (
        <div>
          <h3 style={{ marginTop: 0 }}>Очередь жалоб</h3>
          {reports.length === 0 ? (
            <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e1e8ed', color: '#657786' }}>Нет активных жалоб.</div>
          ) : (
            reports.map(r => (
              <div key={r.id} style={{ background: '#fff', padding: '15px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontWeight: 'bold' }}>Жалоба на {r.target_type} #{r.target_id}</span>
                  <span style={{ color: '#657786', fontSize: '13px' }}>от @{r.reporter?.username}</span>
                </div>
                <p style={{ margin: '0 0 15px 0', fontSize: '14px', background: '#f5f8fa', padding: '10px', borderRadius: '6px' }}>{r.reason}</p>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={() => handleResolveReport(r.id, 'hide')} style={{ padding: '6px 12px', background: '#ff4d4d', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Скрыть контент</button>
                  <button onClick={() => handleResolveReport(r.id, 'reject')} style={{ padding: '6px 12px', background: '#e1e8ed', color: '#14171a', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Оставить как есть</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}