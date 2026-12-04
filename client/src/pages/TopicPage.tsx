import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api';
import type { Topic, Reply, User } from '../types';

// Компонент для вывода одного ответа (и его вложенных ответов)
const ReplyItem = ({ reply }: { reply: Reply }) => {
  return (
    <div style={{ marginLeft: reply.parent_id ? '20px' : '0', marginTop: '15px', borderLeft: reply.parent_id ? '2px solid #e1e8ed' : 'none', paddingLeft: reply.parent_id ? '15px' : '0' }}>
      <div style={{ background: '#fff', padding: '15px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
          <b>{reply.author.display_name}</b> <span style={{ color: '#657786', fontSize: '12px' }}>{new Date(reply.created_at).toLocaleString()}</span>
        </div>
        <p style={{ margin: '0 0 10px 0' }}>{reply.body}</p>
      </div>
      {reply.children && reply.children.map(child => (
        <ReplyItem key={child.id} reply={child} />
      ))}
    </div>
  );
};

export default function TopicPage() {
  const { id } = useParams<{ id: string }>();
  const topicId = Number(id);

  const [topic, setTopic] = useState<Topic | null>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [replyBody, setReplyBody] = useState('');

  const loadData = async () => {
    try {
      const [topicData, meData] = await Promise.all([
        api.forum.getTopic(topicId),
        api.auth.me().catch(() => null)
      ]);
      setTopic(topicData.topic);
      setReplies(topicData.replies);
      if (meData) setMe(meData.user);
    } catch (err: any) {
      setError(err.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [topicId]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyBody.trim()) return;
    
    try {
      await api.forum.createReply(topicId, replyBody);
      setReplyBody('');
      loadData(); // Перезагружаем, чтобы увидеть новый ответ
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading) return <div style={{ padding: '20px' }}>Загрузка темы...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;
  if (!topic) return <div>Тема не найдена</div>;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <Link to={`/forum/category/${topic.category_id}`} style={{ color: '#1da1f2', textDecoration: 'none', marginBottom: '10px', display: 'inline-block' }}>
        ← Назад к темам
      </Link>

      {/* Заголовок и тело темы */}
      <div style={{ background: '#fff', border: '1px solid #e1e8ed', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
        <h2 style={{ marginTop: 0 }}>{topic.title}</h2>
        <div style={{ color: '#657786', fontSize: '14px', marginBottom: '15px' }}>
          Автор: <b>{topic.author.display_name}</b> | {new Date(topic.created_at).toLocaleString()}
        </div>
        <p style={{ fontSize: '16px', whiteSpace: 'pre-wrap' }}>{topic.body}</p>
      </div>

      {/* Список ответов */}
      <h3>Ответы ({topic.replies_count})</h3>
      {replies.length === 0 ? <p>Пока нет ответов.</p> : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {replies.map(reply => (
            <ReplyItem key={reply.id} reply={reply} />
          ))}
        </div>
      )}

      {/* Форма ответа */}
      {me && !topic.is_locked && (
        <form onSubmit={handleReply} style={{ marginTop: '30px', background: '#fff', padding: '15px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
          <h4 style={{ marginTop: 0 }}>Ваш ответ</h4>
          <textarea 
            value={replyBody} 
            onChange={e => setReplyBody(e.target.value)} 
            required 
            rows={4}
            placeholder="Напишите что-нибудь..."
            style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box', marginBottom: '10px' }}
          />
          <button type="submit" style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
            Отправить
          </button>
        </form>
      )}

      {topic.is_locked && (
        <div style={{ marginTop: '20px', padding: '15px', background: '#ffeeba', color: '#856404', borderRadius: '8px' }}>
          🔒 Эта тема закрыта. Новые ответы запрещены.
        </div>
      )}
    </div>
  );
}