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
  const [thread, setThread] = useState<Post[]>([]); // Стейт для тредов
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
      setThread(postData.thread || []); // Сохраняем тред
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

      {/* Выводим весь тред по порядку (сверху вниз) */}
      <div style={{ borderLeft: '3px solid #e1e8ed', marginLeft: '15px', paddingLeft: '20px' }}>
        {thread.map((t, index) => (
          <div key={t.id} style={{ position: 'relative', marginBottom: '15px' }}>
            {/* Точка-маркер на линии */}
            <div style={{ position: 'absolute', left: '-26px', top: '20px', width: '10px', height: '10px', borderRadius: '50%', background: '#1da1f2' }}></div>
            
            <PostCard 
              post={t} 
              me={me} 
              onUpdate={(updated) => {
                 setThread(thread.map(item => item.id === updated.id ? updated : item));
                 if (post && post.id === updated.id) setPost(updated);
              }} 
              onDelete={() => navigate('/')} 
              onReload={loadData} 
              isDetail={true}
            />
            
            {/* Кнопка "Добавить в ветку" для автора каждого поста в треде */}
            {me && me.id === t.author.id && (
              <div style={{ marginTop: '-10px', marginBottom: '20px' }}>
                <Link to={`/compose?reply_to=${t.id}`} style={{ color: '#1da1f2', textDecoration: 'none', fontSize: '14px', fontWeight: 'bold' }}>
                  + Добавить еще один пост в эту ветку
                </Link>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ... Дальше идет блок формы для комментариев и вывод самих комментариев ... */}

      <h3>Комментарии ({comments.length})</h3>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {comments.length === 0 ? (
          <p style={{ color: '#657786' }}>Пока нет комментариев. Будьте первым!</p>
        ) : (
          comments.map(comment => ( // <-- Убрали лишние фигурные скобки
            <CommentItem key={comment.id} comment={comment} postId={postId} me={me} onReplySuccess={loadData} />
          ))
        )}
      </div>
    </div>
  );
}