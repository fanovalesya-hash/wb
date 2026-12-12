import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Notification } from '../types';
import { useSocket } from '../context/SocketContext';

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const socket = useSocket();


  const loadData = async () => {
    try {
      const data = await api.notifications.list();
      setItems(data.items);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleMarkAll = async () => {
    try {
      await api.notifications.markAllRead();
      setItems(items.map(i => ({ ...i, read_at: new Date().toISOString() })));
    } catch (err: any) { alert(err.message); }
  };

  const handleItemClick = async (n: Notification) => {
    if (!n.read_at) {
      try {
        await api.notifications.markRead(n.id);
        setItems(items.map(i => i.id === n.id ? { ...i, read_at: new Date().toISOString() } : i));
      } catch (e) { console.error(e); }
    }
  };

   useEffect(() => {
    if (!socket) return;
    const handleNotif = () => loadData();
    
    socket.on('notification', handleNotif);
    socket.on('system_message', handleNotif);
    
    return () => {
      socket.off('notification', handleNotif);
      socket.off('system_message', handleNotif);
    };
  }, [socket]);

  if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Загрузка...</div>;
  if (error) return <div style={{ color: 'red', padding: '40px', textAlign: 'center' }}>{error}</div>;

  const unreadCount = items.filter(i => !i.read_at).length;

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ margin: 0 }}>Уведомления {unreadCount > 0 && <span style={{ fontSize: '14px', background: '#1da1f2', color: '#fff', padding: '2px 8px', borderRadius: '10px' }}>{unreadCount}</span>}</h2>
        {unreadCount > 0 && (
          <button onClick={handleMarkAll} style={{ background: 'none', border: 'none', color: '#1da1f2', cursor: 'pointer', fontWeight: 'bold' }}>
            Прочитать все
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#657786', background: '#fff', borderRadius: '12px' }}>У вас нет уведомлений.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {items.map(n => {
            let link = '/';
            let text = '';
            
            if (n.type === 'comment' || n.type === 'like' || n.type === 'repost') {
              link = `/post/${n.post_id}`;
              const action = n.type === 'comment' ? 'ответил(а) на ваш пост' : n.type === 'like' ? 'лайкнул(а) ваш пост' : 'сделал(а) репост';
              text = `${n.actor?.display_name} ${action}`;
              if (n.comment_id && n.preview?.comment_text) text = `${n.actor?.display_name} ответил(а): "${n.preview.comment_text}"`;
            } else if (n.type === 'new_post') {
              link = `/post/${n.post_id}`;
              text = `${n.actor?.display_name} опубликовал(а) новый пост`;
              if (n.preview?.community_name) text += ` в #${n.preview.community_name}`;
            } else if (n.type === 'system') {
              link = `/appeals`;
              text = `Системное уведомление`;
            }

            return (
              <Link key={n.id} to={link} onClick={() => handleItemClick(n)} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div style={{ padding: '15px', borderRadius: '12px', background: n.read_at ? '#fff' : '#e8f5fd', border: '1px solid #e1e8ed', display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
                  {n.actor?.avatar_url ? (
                    <img src={n.actor.avatar_url} alt="avatar" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#1da1f2', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                      {n.actor?.display_name?.charAt(0) || 'S'}
                    </div>
                  )}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '14px', marginBottom: '4px', fontWeight: n.read_at ? 'normal' : 'bold' }}>{text}</div>
                    {n.preview?.post_title && <div style={{ fontSize: '13px', color: '#657786', fontWeight: 'bold' }}>«{n.preview.post_title}»</div>}
                    {n.preview?.post_text && !n.preview.post_title && <div style={{ fontSize: '13px', color: '#657786' }}>{n.preview.post_text}</div>}
                    <div style={{ fontSize: '12px', color: '#657786', marginTop: '6px' }}>{new Date(n.created_at).toLocaleString()}</div>
                  </div>
                  {!n.read_at && <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#1da1f2', marginTop: '5px' }} />}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}