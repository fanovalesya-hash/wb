import React, { useEffect, useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { Post, Comment, User } from '../types';
import PostCard from '../components/PostCard';

// --- Компонент комментария ---
const CommentItem = ({ 
  comment, postId, me, postAuthorId, isCommunityPost, allComments, onReplySuccess 
}: { 
  comment: Comment; postId: number; me: User | null; postAuthorId: number; isCommunityPost: boolean; allComments: Comment[]; onReplySuccess: () => void;
}) => {
  const [isReplying, setIsReplying] = useState(false);
  const [isQuoting, setIsQuoting] = useState(false);
  const [replyText, setReplyText] = useState('');

  const quotedComment = comment.quote_comment_id ? allComments.find(c => c.id === comment.quote_comment_id) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    try {
      await api.posts.addComment(
        postId, 
        replyText, 
        isReplying ? comment.id : undefined, 
        isQuoting ? comment.id : undefined
      );
      setReplyText('');
      setIsReplying(false);
      setIsQuoting(false);
      onReplySuccess();
    } catch (err: any) { alert(err.message); }
  };

  const handleLike = async () => {
    try {
      await api.posts.toggleCommentLike(comment.id);
      onReplySuccess(); // перезагружаем для обновления лайков
    } catch (err: any) { alert(err.message); }
  };

  const handleSolution = async () => {
    try {
      await api.posts.markSolution(comment.id);
      onReplySuccess();
    } catch (err: any) { alert(err.message); }
  };

  const canMarkSolution = isCommunityPost && me && me.id === postAuthorId;

  return (
    <div style={{ marginLeft: comment.parent_id ? '20px' : '0', marginTop: '15px', borderLeft: comment.parent_id ? '2px solid #e1e8ed' : 'none', paddingLeft: comment.parent_id ? '15px' : '0' }}>
      <div style={{ background: comment.is_solution ? '#f0fdf4' : '#fff', padding: '15px', borderRadius: '8px', border: comment.is_solution ? '1px solid #22c55e' : '1px solid #e1e8ed' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
          <Link to={`/profile/${comment.author.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <b>{comment.author.display_name}</b> <span style={{ color: '#657786', fontSize: '13px' }}>@{comment.author.username}</span>
            {comment.is_solution && <span style={{ marginLeft: '8px', fontSize: '12px', color: '#22c55e', fontWeight: 'bold' }}>✅ Решение</span>}
          </Link>
          <span style={{ color: '#657786', fontSize: '12px' }}>{new Date(comment.created_at).toLocaleString()}</span>
        </div>

        {quotedComment && (
          <div style={{ borderLeft: '3px solid #1da1f2', paddingLeft: '10px', margin: '10px 0', color: '#657786', fontSize: '13px', fontStyle: 'italic' }}>
            <b>{quotedComment.author.display_name}:</b> {quotedComment.text.slice(0, 100)}{quotedComment.text.length > 100 ? '...' : ''}
          </div>
        )}

        <p style={{ margin: '0 0 10px 0', whiteSpace: 'pre-wrap' }}>{comment.text}</p>
        
        <div style={{ display: 'flex', gap: '15px', fontSize: '13px', color: '#657786', alignItems: 'center' }}>
          <button onClick={handleLike} style={{ background: 'none', border: 'none', cursor: 'pointer', color: comment.liked ? 'red' : '#657786', padding: 0 }}>
            {comment.liked ? '❤️' : '🤍'} {comment.likes_count || 0}
          </button>

          {me && (
            <>
              <button onClick={() => { setIsReplying(!isReplying); setIsQuoting(false); }} style={{ background: 'none', border: 'none', color: '#1da1f2', cursor: 'pointer', padding: 0 }}>Ответить</button>
              {isCommunityPost && (
                <button onClick={() => { setIsQuoting(!isQuoting); setIsReplying(false); }} style={{ background: 'none', border: 'none', color: '#1da1f2', cursor: 'pointer', padding: 0 }}>Цитировать</button>
              )}
            </>
          )}

          {canMarkSolution && (
            <button onClick={handleSolution} style={{ background: 'none', border: 'none', color: '#22c55e', cursor: 'pointer', padding: 0, fontWeight: 'bold' }}>
              {comment.is_solution ? 'Снять решение' : 'Отметить решением'}
            </button>
          )}
        </div>
      </div>

      {(isReplying || isQuoting) && (
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '10px', marginTop: '10px', marginBottom: '10px' }}>
          <input value={replyText} onChange={e => setReplyText(e.target.value)} placeholder={isQuoting ? `Цитата @${comment.author.username}...` : `Ответ @${comment.author.username}...`} style={{ flex: 1, padding: '8px', borderRadius: '20px', border: '1px solid #ccc' }} autoFocus />
          <button type="submit" style={{ padding: '5px 15px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '20px', cursor: 'pointer' }}>Отправить</button>
        </form>
      )}

      {comment.children && comment.children.map(child => (
        <CommentItem key={child.id} comment={child} postId={postId} me={me} postAuthorId={postAuthorId} isCommunityPost={isCommunityPost} allComments={allComments} onReplySuccess={onReplySuccess} />
      ))}
    </div>
  );
};

// --- Основная страница ---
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

  useEffect(() => { loadData(); /* eslint-disable-next-line */ }, [postId]);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      await api.posts.addComment(postId, newComment);
      setNewComment('');
      loadData();
    } catch (err: any) { alert(err.message); }
  };

  // Плоский список комментариев для поиска цитат
  const flatComments = useMemo(() => {
    const flat: Comment[] = [];
    const walk = (nodes: Comment[]) => {
      for (const n of nodes) {
        flat.push(n);
        if (n.children) walk(n.children);
      }
    };
    walk(comments);
    return flat;
  }, [comments]);

  if (loading) return <div style={{ padding: '20px', textAlign: 'center' }}>Загрузка...</div>;
  if (error) return <div style={{ color: 'red', padding: '20px', textAlign: 'center' }}>{error}</div>;
  if (!post) return null;

  const isCommunityPost = post.post_type === 'post';

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <Link to="/" style={{ color: '#1da1f2', textDecoration: 'none', marginBottom: '15px', display: 'inline-block' }}>
        ← Назад
      </Link>

      {/* Если заметка — показываем ветку. Если пост — просто карточку. */}
      {!isCommunityPost ? (
        <div style={{ position: 'relative' }}>
          {thread.map((t, index) => {
            const isCurrent = t.id === post.id;
            return (
              <div key={t.id} style={{ position: 'relative', paddingBottom: '10px' }}>
                {index !== thread.length - 1 && (
                  <div style={{ position: 'absolute', left: '35px', top: '50px', bottom: '-10px', width: '2px', background: '#e1e8ed', zIndex: 0 }}></div>
                )}
                <div style={{ position: 'relative', zIndex: 1 }}>
                  <PostCard
                    post={t} me={me}
                    onUpdate={(updated) => {
                      setThread(thread.map(item => item.id === updated.id ? updated : item));
                      if (isCurrent) setPost(updated);
                    }}
                    onDelete={() => navigate('/')}
                    onReload={loadData}
                    isDetail={isCurrent}
                    thread_count={t.thread_count}
                  />
                </div>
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
      ) : (
        <PostCard post={post} me={me} onUpdate={setPost} onDelete={() => navigate('/')} onReload={loadData} isDetail={true} />
      )}

      <hr style={{ border: 'none', borderTop: '1px solid #e1e8ed', margin: '20px 0' }} />

      {/* ФОРМА КОММЕНТАРИЯ */}
      {me ? (
        <form onSubmit={handleAddComment} style={{ marginBottom: '20px', display: 'flex', gap: '10px' }}>
          <input
            type="text" value={newComment} onChange={(e) => setNewComment(e.target.value)}
            placeholder="Написать комментарий..."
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

      <h3>Комментарии ({flatComments.length})</h3>
      
      {/* СПИСОК КОММЕНТАРИЕВ */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {comments.length === 0 ? (
          <p style={{ color: '#657786' }}>Пока нет комментариев. Будьте первым!</p>
        ) : (
          comments.map(comment => (
            <CommentItem
              key={comment.id}
              comment={comment}
              postId={postId}
              me={me}
              postAuthorId={post.author.id}
              isCommunityPost={isCommunityPost}
              allComments={flatComments}
              onReplySuccess={loadData}
            />
          ))
        )}
      </div>
    </div>
  );
}