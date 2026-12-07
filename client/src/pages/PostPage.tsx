import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { Post, Comment, User } from '../types';
import PostCard from '../components/PostCard';

const CommentItem = ({ comment, postId, me, onReplySuccess }: { comment: Comment, postId: number, me: User | null, onReplySuccess: () => void }) => {
  const [isReplying, setIsReplying] = useState(false);
  const [replyText, setReplyText] = useState('');

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    try {
      await api.posts.addComment(postId, replyText, comment.id); 
      setReplyText('');
      setIsReplying(false);
      onReplySuccess(); 
    } catch (err: any) { alert(err.message); }
  };

  return (
    <div style={{ marginLeft: comment.parent_id ? '20px' : '0', marginTop: '15px', borderLeft: comment.parent_id ? '2px solid #e1e8ed' : 'none', paddingLeft: comment.parent_id ? '15px' : '0' }}>
      <div style={{ background: '#fff', padding: '15px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
          <Link to={`/profile/${comment.author.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <b>{comment.author.display_name}</b> <span style={{ color: '#657786', fontSize: '13px' }}>@{comment.author.username}</span>
          </Link>
          <span style={{ color: '#657786', fontSize: '12px' }}>{new Date(comment.created_at).toLocaleString()}</span>
        </div>
        <p style={{ margin: '0 0 5px 0', whiteSpace: 'pre-wrap' }}>{comment.text}</p>
        
        {me && (
          <button onClick={() => setIsReplying(!isReplying)} style={{ background: 'none', border: 'none', color: '#1da1f2', cursor: 'pointer', padding: 0, fontSize: '13px' }}>
            Ответить
          </button>
        )}
      </div>

      {isReplying && (
        <form onSubmit={handleReply} style={{ display: 'flex', gap: '10px', marginTop: '10px', marginBottom: '10px' }}>
          <input value={replyText} onChange={e => setReplyText(e.target.value)} placeholder={`Ответ @${comment.author.username}...`} style={{ flex: 1, padding: '8px', borderRadius: '20px', border: '1px solid #ccc' }} autoFocus />
          <button type="submit" style={{ padding: '5px 15px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer' }}>Отправить</button>
        </form>
      )}

      {comment.children && comment.children.map(child => (
        <CommentItem key={child.id} comment={child} postId={postId} me={me} onReplySuccess={onReplySuccess} />
      ))}
    </div>
  );
};

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const postId = Number(id);
  const navigate = useNavigate();

  const [post, setPost] = useState<Post | null>(null);
  const [thread, setThread] = useState<Post[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [newComment, setNewComment] = useState('');

  const loadData = async () => {
    try {
      const [postData, meData] = await Promise.all([
        api.posts.get(postId),
        api.auth.me().catch(() => null)
      ]);
      setPost(postData.post);
      setThread(postData.thread || []);
      setComments(postData.comments);
      if (meData) setMe(meData.user);
    } catch (err: any) {
      setError(err.message || 'Пост не найден');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [postId]);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      await api.posts.addComment(postId, newComment);
      setNewComment('');
      loadData();
    } catch (err: any) { alert(err.message); }
  };

  if (loading) return <div style={{ padding: '20px' }}>Загрузка...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px' }}>{error}</div>;
  if (!post) return null;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <Link to="/" style={{ color: '#1da1f2', textDecoration: 'none', marginBottom: '15px', display: 'inline-block' }}>
        ← Назад в ленту
      </Link>

      {/* ВЫВОД ЦЕПОЧКИ ПОСТОВ (ВЕТКИ) */}
      <div style={{ position: 'relative' }}>
        {thread.map((t, index) => {
          const isCurrent = t.id === post.id; // Это тот пост, который мы открыли?
          
          return (
            <div key={t.id} style={{ position: 'relative', paddingBottom: '10px' }}>
              
              {/* Соединительная линия ветки */}
              {index !== thread.length - 1 && (
                <div style={{ position: 'absolute', left: '35px', top: '50px', bottom: '-10px', width: '2px', background: '#e1e8ed', zIndex: 0 }}></div>
              )}

              <div style={{ position: 'relative', zIndex: 1 }}>
                <PostCard 
                  post={t} 
                  me={me} 
                  onUpdate={(updated) => {
                    setThread(thread.map(item => item.id === updated.id ? updated : item));
                    if (isCurrent) setPost(updated);
                  }} 
                  onDelete={() => navigate('/')} 
                  onReload={loadData} 
                  isDetail={isCurrent} // Кликабельны все, кроме открытого
                  thread_count={t.thread_count} // Передаем счетчик ветки
                />
              </div>

              {/* Кнопка "Добавить в ветку" (только для автора и только под последним постом) */}
              {me && me.id === t.author.id && index === thread.length - 1 && (
                <div style={{ marginTop: '-5px', marginBottom: '15px', marginLeft: '50px' }}>
                  <Link to={`/compose?reply_to=${t.id}`} style={{ color: '#1da1f2', textDecoration: 'none', fontSize: '14px', fontWeight: 'bold' }}>
                    + Добавить еще один пост в эту ветку
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid #e1e8ed', margin: '20px 0' }} />

      {/* ФОРМА И ВЫВОД КОММЕНТАРИЕВ (для текущего поста) */}
      {me ? (
        <form onSubmit={handleAddComment} style={{ marginBottom: '20px', display: 'flex', gap: '10px' }}>
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Написать комментарий к этому посту..."
            style={{ flex: 1, padding: '12px', borderRadius: '20px', border: '1px solid #ccc' }}
          />
          <button type="submit" style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}>
            Ответить
          </button>
        </form>
      ) : (
        <div style={{ marginTop: '20px', marginBottom: '20px', padding: '15px', background: '#f5f8fa', borderRadius: '8px', textAlign: 'center' }}>
          <Link to="/login" style={{ color: '#1da1f2', fontWeight: 'bold' }}>Войдите</Link>, чтобы оставить комментарий.
        </div>
      )}

      <h3>Комментарии ({comments.length})</h3>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {comments.length === 0 ? (
          <p style={{ color: '#657786' }}>Пока нет комментариев. Будьте первым!</p>
        ) : (
          comments.map(comment => (
            <CommentItem key={comment.id} comment={comment} postId={postId} me={me} onReplySuccess={loadData} />
          ))
        )}
      </div>
    </div>
  );
}