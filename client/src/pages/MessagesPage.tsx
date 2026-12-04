import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { Conversation, Message, User } from '../types';

export default function MessagesPage() {
  const { userId } = useParams<{ userId?: string }>();
  const activeUserId = userId ? Number(userId) : null;
  const navigate = useNavigate();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeUser, setActiveUser] = useState<User | null>(null);
  
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [text, setText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Автоскролл вниз при новых сообщениях
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (messages.length > 0) scrollToBottom();
  }, [messages]);

  // Загружаем мои данные и список диалогов
  useEffect(() => {
    Promise.all([
      api.auth.me(),
      api.messages.conversations()
    ]).then(([meData, convData]) => {
      setMe(meData.user);
      setConversations(convData.items);
    }).catch(err => setError(err.message)).finally(() => setLoading(false));
  }, []);

  // Загружаем историю переписки с конкретным пользователем
  useEffect(() => {
    if (!activeUserId) {
      setMessages([]);
      setActiveUser(null);
      return;
    }

    const loadChat = async () => {
      try {
        const data = await api.messages.getConversation(activeUserId);
        setActiveUser(data.user);
        setMessages(data.messages);
        
        // Помечаем последнее сообщение как прочитанное, если оно от собеседника
        const lastMsg = data.messages[data.messages.length - 1];
        if (lastMsg && !lastMsg.is_read && lastMsg.recipient_id === me?.id) {
          await api.messages.markRead(lastMsg.id);
        }
      } catch (err: any) {
        alert(err.message);
        navigate('/messages');
      }
    };
    loadChat();
  }, [activeUserId, me]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !activeUserId) return;

    try {
      const { message } = await api.messages.sendMessage(activeUserId, text);
      setMessages([...messages, message]);
      setText('');
      // Обновляем список диалогов (чтобы в сайдбаре обновилось последнее сообщение)
      api.messages.conversations().then(data => setConversations(data.items));
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading) return <div style={{ padding: '20px' }}>Загрузка...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;

  return (
    <div style={{ maxWidth: '900px', margin: '20px auto', background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', display: 'flex', height: '70vh', overflow: 'hidden' }}>
      
      {/* Левый сайдбар (Список диалогов) */}
      <div style={{ width: '300px', borderRight: '1px solid #e1e8ed', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '15px', borderBottom: '1px solid #e1e8ed', background: '#f5f8fa' }}>
          <h3 style={{ margin: 0 }}>Чаты</h3>
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {conversations.length === 0 ? (
            <p style={{ padding: '15px', color: '#657786' }}>У вас пока нет сообщений.</p>
          ) : (
            conversations.map(conv => (
              <div 
                key={conv.id} 
                onClick={() => navigate(`/messages/${conv.user.id}`)}
                style={{ padding: '15px', borderBottom: '1px solid #e1e8ed', cursor: 'pointer', background: activeUserId === conv.user.id ? '#e8f5fd' : 'transparent' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <b>{conv.user.display_name}</b>
                  {conv.unread_count > 0 && (
                    <span style={{ background: '#1da1f2', color: '#fff', borderRadius: '10px', padding: '2px 6px', fontSize: '12px' }}>
                      {conv.unread_count}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '13px', color: '#657786', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {conv.last_message?.text || 'Нет сообщений'}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Правая часть (Окно чата) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#fff' }}>
        {!activeUserId ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#657786' }}>
            Выберите чат слева или начните переписку из профиля пользователя
          </div>
        ) : (
          <>
            {/* Шапка чата */}
            <div style={{ padding: '15px', borderBottom: '1px solid #e1e8ed', background: '#f5f8fa', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Link to={`/profile/${activeUser?.id}`} style={{ textDecoration: 'none', color: '#14171a', fontWeight: 'bold' }}>
                {activeUser?.display_name}
              </Link>
            </div>

            {/* История сообщений */}
            <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {messages.map(msg => {
                const isMe = msg.sender_id === me?.id;
                return (
                  <div key={msg.id} style={{ alignSelf: isMe ? 'flex-end' : 'flex-start', maxWidth: '70%' }}>
                    <div style={{ background: isMe ? '#1da1f2' : '#e1e8ed', color: isMe ? '#fff' : '#14171a', padding: '10px 15px', borderRadius: '15px', borderBottomRightRadius: isMe ? '2px' : '15px', borderBottomLeftRadius: isMe ? '15px' : '2px', wordBreak: 'break-word' }}>
                      {msg.text}
                    </div>
                    <div style={{ fontSize: '11px', color: '#657786', textAlign: isMe ? 'right' : 'left', marginTop: '3px' }}>
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Поле ввода */}
            <form onSubmit={handleSend} style={{ padding: '15px', borderTop: '1px solid #e1e8ed', display: 'flex', gap: '10px' }}>
              <input 
                type="text" 
                value={text} 
                onChange={e => setText(e.target.value)} 
                placeholder="Напишите сообщение..." 
                style={{ flex: 1, padding: '10px', borderRadius: '20px', border: '1px solid #ccc', outline: 'none' }}
              />
              <button type="submit" style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}>
                Отправить
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}