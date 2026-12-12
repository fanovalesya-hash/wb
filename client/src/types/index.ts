export type Role = 'admin' | 'mod' | 'user';
export type PostType = 'note' | 'post';

export interface User {
  id: number;
  username: string;
  email?: string;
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
  is_banned?: boolean; // <-- Добавили
}

export interface Tag {
  id: number;
  name: string;
  is_community: boolean;
  community_id: number | null;
}

export interface Community {
  id: number;
  tag_id: number;
  tag_name: string;
  description: string;
  avatar_url: string | null;
  rules: string;
  created_at: string;
  subscribers_count: number;  // <-- Добавили
  posts_count: number;        // <-- Добавили
  is_subscribed: boolean;
  notify_new_posts: boolean;
  is_keeper: boolean;
  keepers?: User[];
}
export interface CommunityCandidate {
  id: number;
  tag_id: number;
  tag_name: string;
  unique_authors_count: number;
  detected_at: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface TagReputation {
  tag_id: number;
  tag_name: string;
  score: number;
}

export interface Post {
  id: number;
  author: User;
  created_at: string;
  type: 'post' | 'repost';
  post_type: PostType;
  title: string | null;
  text?: string;
  tags?: Tag[];
  liked: boolean;
  reposted: boolean;
  bookmarked: boolean;
  reply_to_post_id: number | null;
  thread_count?: number;
  likes_count?: number;
  reposts_count?: number;
  comments_count?: number;
  top_comment?: Comment | null;
  is_hidden?: boolean;
  hidden_reason?: string | null;
  images: string[];
  original?: Post | null;
}

export interface Comment {
  id: number;
  parent_id: number | null;
  quote_comment_id: number | null;
  text: string;
  created_at: string;
  author: User;
  children: Comment[];
  likes_count?: number;
  liked?: boolean;
  is_solution?: boolean;
  is_hidden?: boolean;
  tag_reputation_weight?: number;
}

export interface Notification {
  id: number;
  type: 'comment' | 'like' | 'repost' | 'new_post' | 'system';
  actor: User | null;
  post_id: number | null;
  comment_id: number | null;
  community_id: number | null;
  payload: any;
  read_at: string | null;
  created_at: string;
  preview?: {
    post_title: string | null;
    post_text: string | null;
    post_type: string | null;
    comment_text: string | null;
    community_name: string | null;
  };
}

export interface SystemMessage {
  id: number;
  type: string;
  text: string;
  read_at: string | null;
  created_at: string;
}

export interface Report {
  id: number;
  reporter: User;
  target_type: 'post' | 'comment' | 'user' | 'community';
  target_id: number;
  reason: string;
  status: 'pending' | 'resolved' | 'rejected';
  created_at: string;
}

export interface Appeal {
  id: number;
  user: User;
  target_type: 'post_ban' | 'user_ban';
  target_id: number;
  text: string;
  status: 'pending' | 'resolved' | 'rejected';
  created_at: string;
}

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
  id: number | 'system';
  user: User | { id: 'system'; username: 'system'; display_name: 'SYSTEMA'; avatar_url: null; role: 'system'; is_system: true };
  unread_count: number;
  last_message: {
    id: number;
    text: string;
    sender_id: number | 'system';
    is_read: boolean;
    created_at: string;
  } | null;
}

export interface ApiError {
  error: { status: number; message: string; details?: any };
}

export interface PaginatedPosts {
  scope?: string;
  items: Post[];
  next_cursor: number | null;
}

export interface PaginatedCommunities {
  items: Community[];
  next_cursor: number | null;
}

export interface PaginatedNotifications {
  items: Notification[];
  next_cursor: number | null;
  unread_count: number;
}

export interface CommunityCandidate {
  id: number;
  tag_id: number;
  tag_name: string;
  unique_authors_count: number;
  detected_at: string;
  status: 'pending' | 'approved' | 'rejected';
}