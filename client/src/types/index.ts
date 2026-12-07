// --- Общие типы ---
export type Role = 'admin' | 'mod' | 'user';

export interface User {
  id: number;
  username: string;
  email?: string; // Приходит только в /auth/me
  display_name: string;
  bio: string;
  avatar_url: string | null;
  role: Role;
  karma: number;
  created_at: string;
  is_following?: boolean;
  is_me?: boolean;
  followers_count?: number;
  following_count?: number;
  posts_count?: number;
  topics_count?: number;
}

// --- Посты (Лента) ---
export interface Post {
  id: number;
  author: User;
  created_at: string;
  type: 'post' | 'repost';
  liked: boolean;
  reposted: boolean;
  // Поля для обычного поста
  text?: string;
  likes_count?: number;
  reposts_count?: number;
  comments_count?: number;
  // Поля для репоста
  original?: Post | null; 
  thread_count?: number;
  images: string[]; // <--- Добавили
  bookmarked: boolean;
  reply_to_post_id: number | null;
}

export interface Comment {
  id: number;
  parent_id: number | null;
  text: string;
  created_at: string;
  author: User;
  children: Comment[];
}

// --- Форум ---
export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  position: number;
  topics_count?: number;
  last_activity_at?: string;
}

export interface Topic {
  id: number;
  category_id: number;
  title: string;
  body: string;
  is_pinned: boolean;
  is_locked: boolean;
  replies_count: number;
  created_at: string;
  last_activity_at: string;
  author: User;
}

export interface Reply {
  id: number;
  parent_id: number | null;
  body: string;
  created_at: string;
  author: User;
  children: Reply[];
}

// --- Личные сообщения ---
export interface Message {
  id: number;
  conversation_id: number;
  sender_id: number;
  recipient_id: number;
  text: string;
  read_at: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Conversation {
  id: number;
  user: User;
  unread_count: number;
  last_message: {
    id: number;
    text: string;
    sender_id: number;
    is_read: boolean;
    created_at: string;
  } | null;
}

// --- Ответы API (пагинация и ошибки) ---
export interface ApiError {
  error: {
    status: number;
    message: string;
    details?: any;
  };
}

export interface PaginatedPosts {
  scope?: string;
  items: Post[];
  next_cursor: number | null;
}

export interface PaginatedTopics {
  category: Category;
  items: Topic[];
  page: number;
  total: number;
  pages: number;
}