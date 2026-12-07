import type {
  ApiError, User, Post, Comment, Category, Topic, Reply, Message, Conversation, PaginatedPosts, PaginatedTopics
} from '../types';

const BASE_URL = 'http://localhost:3001'; 

// Базовый класс для ошибок API
export class ApiRequestError extends Error {
  status: number;
  details?: any;
  constructor(status: number, message: string, details?: any) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Универсальная функция для fetch
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${BASE_URL}${endpoint}`;
  
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include', 
  });

  let data;
  try {
    data = await response.json();
  } catch (e) {
    data = null;
  }

  if (!response.ok) {
    const errorData = data as ApiError;
    throw new ApiRequestError(
      response.status,
      errorData?.error?.message || 'Произошла ошибка',
      errorData?.error?.details
    );
  }

  return data as T;
}

// Основной объект API
export const api = {
  auth: {
    register: (body: { username: string; email: string; password: string; display_name?: string }) =>
      request<{ user: User }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
    
    login: (body: { login: string; password: string }) =>
      request<{ user: User }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    
    me: () => request<{ user: User; unread_messages: number }>('/auth/me'),
    logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  },

  posts: {
    feed: (params?: { scope?: 'all' | 'following'; limit?: number; cursor?: number }) => {
      const qs = new URLSearchParams(params as any).toString();
      return request<PaginatedPosts>(`/feed?${qs}`);
    },
    get: (id: number) => request<{ post: Post; thread: Post[]; comments: Comment[] }>(`/posts/${id}`), // Теперь возвращает thread
    create: (data: { text?: string; images?: string[]; reply_to_post_id?: number | null }) => 
      request<{ post: Post }>('/posts', { method: 'POST', body: JSON.stringify(data) }),
    
    uploadImages: async (files: FileList) => {
      const formData = new FormData();
      Array.from(files).forEach(f => formData.append('images', f));
      const res = await fetch('http://localhost:3001/upload', { method: 'POST', body: formData, credentials: 'include' });
      if (!res.ok) throw new Error('Ошибка загрузки фото');
      return (await res.json()) as { urls: string[] };
    },
    edit: (id: number, data: { text?: string; images?: string[] }) => 
      request<{ post: Post }>(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id: number) => request<{ deleted: boolean; id: number }>(`/posts/${id}`, { method: 'DELETE' }),
    toggleLike: (id: number) => request<{ post_id: number; liked: boolean; likes_count: number }>(`/posts/${id}/like`, { method: 'POST' }),
    toggleRepost: (id: number) => request<{ post_id: number; reposted: boolean; reposts_count: number }>(`/posts/${id}/repost`, { method: 'POST' }),
    addComment: (id: number, text: string, parent_id?: number) =>
    request<{ comment: Comment }>(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ text, parent_id }) }),
    toggleBookmark: (id: number) => request<{ post_id: number; bookmarked: boolean }>(`/posts/${id}/bookmark`, { method: 'POST' }),
  },

  forum: {
    categories: () => request<{ items: Category[] }>('/categories'),
    createCategory: (body: { name: string; slug: string; description?: string; position?: number }) =>
      request<{ category: Category }>('/categories', { method: 'POST', body: JSON.stringify(body) }),
    topics: (categoryId: number, page = 1) => request<PaginatedTopics>(`/categories/${categoryId}/topics?page=${page}`),
    getTopic: (id: number) => request<{ topic: Topic; category: Category; replies: Reply[] }>(`/topics/${id}`),
    createTopic: (body: { category_id: number; title: string; body: string; is_pinned?: boolean }) =>
      request<{ topic: Topic; category: Category; replies: Reply[] }>('/topics', { method: 'POST', body: JSON.stringify(body) }),
    createReply: (topicId: number, body: string, parent_id?: number) =>
      request<{ reply: Reply }>(`/topics/${topicId}/replies`, { method: 'POST', body: JSON.stringify({ body, parent_id }) }),
    setTopicFlags: (id: number, flags: { is_pinned?: boolean; is_locked?: boolean }) =>
      request<{ topic: Topic }>(`/topics/${id}`, { method: 'PATCH', body: JSON.stringify(flags) }),
  },

  users: {
    search: (q: string) => request<{ items: User[] }>(`/users/search?q=${encodeURIComponent(q)}`),
    updateMe: (body: { display_name?: string; bio?: string; avatar_url?: string }) =>
      request<{ user: User }>('/users/me', { method: 'PATCH', body: JSON.stringify(body) }),
    getUser: (id: number) => request<{ user: User; posts: PaginatedPosts; topics: Topic[] }>(`/users/${id}`),
    getUserPosts: (id: number, cursor?: number) => {
      const qs = cursor ? `?cursor=${cursor}` : '';
      return request<PaginatedPosts>(`/users/${id}/posts${qs}`);
    },
    toggleFollow: (id: number) => request<{ user_id: number; following: boolean; followers_count: number }>(`/users/${id}/follow`, { method: 'POST' }),
    setRole: (id: number, role: string) => request<{ user_id: number; role: string }>(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    getBookmarks: (cursor?: number) => {
      const qs = cursor ? `?cursor=${cursor}` : '';
      return request<PaginatedPosts>(`/users/me/bookmarks${qs}`);
    },
  },

  messages: {
    conversations: () => request<{ items: Conversation[]; total_unread: number }>('/conversations'),
    getConversation: (userId: number, params?: { before?: number; after?: number }) => {
      const qs = params ? `?${new URLSearchParams(params as any).toString()}` : '';
      return request<{ conversation_id: number | null; user: User; messages: Message[]; has_more: boolean }>(`/conversations/${userId}${qs}`);
    },
    sendMessage: (recipient_id: number, text: string) =>
      request<{ message: Message }>('/messages', { method: 'POST', body: JSON.stringify({ recipient_id, text }) }),
    markRead: (messageId: number) => request<{ marked: number; up_to_id: number }>(`/messages/${messageId}/read`, { method: 'POST' }),
    unreadCount: () => request<{ unread: number }>('/messages/unread'),
  },
};