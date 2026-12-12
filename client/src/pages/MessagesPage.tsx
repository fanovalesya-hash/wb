import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { Conversation, Message, User, SystemMessage } from '../types';
import { useSocket } from '../context/SocketContext';

export default function MessagesPage() {
  const { userId } = useParams<{ userId?: string }>();
  const activeUserId = userId === 'system' ? 'system' : userId ? Number(userId) : null;
  const navigate = useNavigate();
  const socket = useSocket();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [systemMessages, setSystemMessages] = useState<SystemMessage[]>([]);
  
  const [activeUser, setActiveUser] = useState<any>(null);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  
  // Поиск пользователей
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });

  useEffect(() => { scrollToBottom(); }, [messages, systemMessages]);

  useEffect(() => {
    Promise.all([api.auth.me(), api.messages.conversations()])
      .then(([meData, convData]) => {
        setMe(meData.user);
        setConversations(convData.items);
      }).catch(err => setError(err.message)).finally(() => setLoading(false));
  }, []);

  // Поиск юзеров для нового чата
  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); return; }
    const timer = setTimeout(() => {
      api.users.search(searchQuery).then(res => setSearchResults(res.items)).catch(console.error);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!activeUserId) {
      setMessages([]); setSystemMessages([]); setActiveUser(null); return;
    }

    if (activeUserId === 'system') {
      api.system.messages().then(data => {
        setSystemMessages(data.messages);
        setActiveUser(data.user);
        api.system.markRead().catch(() => {});
      }).catch(err => { alert(err.message); navigate('/messages'); });
    } else {
      api.messages.getConversation(activeUserId as number).then(data => {
        setActiveUser(data.user);
        setMessages(data.messages);
        const lastMsg = data.messages[data.messages.length - 1];
        if (lastMsg && !lastMsg.is_read && lastMsg.recipient_id === me?.id) {
          api.messages.markRead(lastMsg.id).catch(() => {});
        }
      }).catch(err => { alert(err.message); navigate('/messages'); });
    }
  }, [activeUserId, me]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !activeUserId || activeUserId === 'system') return;
    try {
      const { message } = await api.messages.sendMessage(activeUserId as number, text);
      // Оптимистичное обновление: добавляем наше сообщение, но проверяем на дубликат
      setMessages(prev => {
        if (prev.find(m => m.id === message.id)) return prev;
        return [...prev, message];
      });
      setText('');
      // Обновляем сайдбар
      api.messages.conversations().then(data => setConversations(data.items));
    } catch (err: any) { alert(err.message); }
  };

  // Реалтайм: прием сообщений от собеседника
  useEffect(() => {
    if (!socket) return;
    
    const handleMsg = (msg: Message) => {
      // Если сообщение относится к текущему открытому чату
      if (activeUserId === msg.sender_id || activeUserId === msg.recipient_id) {
        setMessages(prev => {
          // Предотвращаем дубликаты
          if (prev.find(m => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        
        // Если сообщение пришло от собеседника — помечаем прочитанным
        if (msg.sender_id === activeUserId) {
          api.messages.markRead(msg.id).catch(() => {});
        }
      }
      // В любом случае обновляем список чатов (чтобы в сайдбаре обновилось последнее сообщение)
      api.messages.conversations().then(data => setConversations(data.items));
    };

    socket.on('new_message', handleMsg);
    return () => { socket.off('new_message', handleMsg); };
  }, [socket, activeUserId]);

  if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Загрузка...</div>;
  if (error) return <div style={{ color: 'red', padding: '40px', textAlign: 'center' }}>{error}</div>;

  return (
    <div style={{ maxWidth: '900px', margin: '20px auto', background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', display: 'flex', height: '75vh', overflow: 'hidden' }}>
      
      {/* Левый сайдбар (Список диалогов) */}
      <div style={{ width: '300px', borderRight: '1px solid #e1e8ed', display: 'flex', flexDirection: 'column', background: '#f5f8fa' }}>
        <div style={{ padding: '15px', borderBottom: '1px solid #e1e8ed' }}>
          <h3 style={{ margin: 0 }}>Чаты</h3>
        </div>
        
        {/* Поиск пользователей для нового чата */}
        <div style={{ padding: '10px', borderBottom: '1px solid #e1e8ed', position: 'relative' }}>
          <input
            type="text" placeholder="Найти пользователя..."
            value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: '20px', border: '1px solid #ccc', boxSizing: 'border-box', outline: 'none' }}
          />
          {searchResults.length > 0 && (
            <div style={{ position: 'absolute', top: '100%', left: '10px', right: '10px', background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', zIndex: 10, maxHeight: '200px', overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
              {searchResults.map(u => (
                <div key={u.id} onClick={() => { navigate(`/messages/${u.id}`); setSearchQuery(''); setSearchResults([]); }}
                  style={{ padding: '10px', borderBottom: '1px solid #eee', cursor: 'pointer' }}>
                  <b>{u.display_name}</b> <span style={{ color: '#657786' }}>@{u.username}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {conversations.map(conv => {
            const isSystem = conv.id === 'system';
            const isActive = isSystem ? activeUserId === 'system' : activeUserId === conv.user.id;
            const displayName = isSystem ? 'СИСТЕМА' : conv.user.display_name;
            const targetId = isSystem ? 'system' : conv.user.id;
            
            return (
              <div key={conv.id} onClick={() => navigate(`/messages/${targetId}`)}
                style={{ padding: '15px', borderBottom: '1px solid #e1e8ed', cursor: 'pointer', background: isActive ? '#e8f5fd' : 'transparent' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <b style={{ color: isSystem ? '#ff4d4d' : 'inherit' }}>{displayName}</b>
                  {conv.unread_count > 0 && (
                    <span style={{ background: '#1da1f2', color: '#fff', borderRadius: '10px', padding: '2px 6px', fontSize: '11px' }}>{conv.unread_count}</span>
                  )}
                </div>
                {conv.last_message && (
                  <div style={{ fontSize: '13px', color: '#657786', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {conv.last_message.text}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Правая часть (Окно чата) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {!activeUserId ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#657786' }}>
            Выберите чат или найдите пользователя слева
          </div>
        ) : (
          <>
            <div style={{ padding: '15px', borderBottom: '1px solid #e1e8ed', background: '#f5f8fa' }}>
              {activeUserId === 'system' ? (
                <b style={{ color: '#ff4d4d' }}>⚙️ СИСТЕМА (уведомления поддержки)</b>
              ) : (
                <Link to={`/profile/${activeUser?.id}`} style={{ textDecoration: 'none', color: '#14171a', fontWeight: 'bold' }}>
                  {activeUser?.display_name}
                </Link>
              )}
            </div>

            <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', background: activeUserId === 'system' ? '#fafafa' : '#fff' }}>
              {activeUserId === 'system' ? (
                systemMessages.map(msg => (
                  <div key={msg.id} style={{ padding: '12px 15px', borderRadius: '8px', background: '#fff', border: '1px solid #e1e8ed', borderLeft: '4px solid #ff4d4d', fontSize: '14px' }}>
                    <div style={{ marginBottom: '5px', color: '#14171a' }}>{msg.text}</div>
                    <div style={{ fontSize: '11px', color: '#657786' }}>{new Date(msg.created_at).toLocaleString()}</div>
                  </div>
                ))
              ) : (
                messages.map(msg => {
                  const isMe = msg.sender_id === me?.id;
                  return (
                    <div key={msg.id} style={{ alignSelf: isMe ? 'flex-end' : 'flex-start', maxWidth: '70%' }}>
                      <div style={{ background: isMe ? '#1da1f2' : '#e1e8ed', color: isMe ? '#fff' : '#14171a', padding: '10px 15px', borderRadius: '15px', wordBreak: 'break-word' }}>
                        {msg.text}
                      </div>
                      <div style={{ fontSize: '11px', color: '#657786', textAlign: isMe ? 'right' : 'left', marginTop: '3px' }}>
                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {activeUserId !== 'system' && (
              <form onSubmit={handleSend} style={{ padding: '15px', borderTop: '1px solid #e1e8ed', display: 'flex', gap: '10px' }}>
                <input type="text" value={text} onChange={e => setText(e.target.value)} placeholder="Напишите сообщение..."
                  style={{ flex: 1, padding: '10px 15px', borderRadius: '20px', border: '1px solid #ccc', outline: 'none' }} />
                <button type="submit" style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}>
                  Отправить
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}