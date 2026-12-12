import type {
  ApiError, User, Post, Comment, Message, Conversation, PaginatedPosts, Tag, Community,
  PaginatedCommunities, CommunityCandidate, Appeal, Report, SystemMessage, PaginatedNotifications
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

    me: () => request<{
      user: User;
      unread_messages: number;
      unread_notifications: number;
      unread_system_messages: number;
    }>('/auth/me'),

    logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  },

  posts: {
    feed: (params?: { scope?: 'all' | 'following'; filter?: 'all' | 'notes' | 'community'; limit?: number; cursor?: number; community_id?: number }) => {
      const qs = new URLSearchParams();
      if (params) {
        if (params.scope) qs.set('scope', params.scope);
        if (params.filter) qs.set('filter', params.filter);
        if (params.limit) qs.set('limit', String(params.limit));
        if (params.cursor) qs.set('cursor', String(params.cursor));
        if (params.community_id) qs.set('community_id', String(params.community_id));
      }
      return request<PaginatedPosts>(`/feed?${qs.toString()}`);
    },

    get: (id: number) => request<{ post: Post; thread: Post[]; comments: Comment[] }>(`/posts/${id}`),

    create: (data: { text?: string; title?: string; tags?: string[]; images?: string[]; reply_to_post_id?: number | null }) =>
      request<{ post: Post }>('/posts', { method: 'POST', body: JSON.stringify(data) }),

    uploadImages: async (files: FileList) => {
      const formData = new FormData();
      Array.from(files).forEach(f => formData.append('images', f));
      const res = await fetch('http://localhost:3001/upload', { method: 'POST', body: formData, credentials: 'include' });
      if (!res.ok) throw new Error('Ошибка загрузки фото');
      return (await res.json()) as { urls: string[] };
    },

    edit: (id: number, data: { text?: string; title?: string; images?: string[] }) =>
      request<{ post: Post }>(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

    delete: (id: number) => request<{ deleted: boolean; id: number }>(`/posts/${id}`, { method: 'DELETE' }),

    toggleLike: (id: number) => request<{ post_id: number; liked: boolean; likes_count: number }>(`/posts/${id}/like`, { method: 'POST' }),

    toggleRepost: (id: number) => request<{ post_id: number; reposted: boolean; reposts_count: number }>(`/posts/${id}/repost`, { method: 'POST' }),

    toggleBookmark: (id: number) => request<{ post_id: number; bookmarked: boolean }>(`/posts/${id}/bookmark`, { method: 'POST' }),

    addComment: (id: number, text: string, parent_id?: number, quote_comment_id?: number) =>
      request<{ comment: Comment }>(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ text, parent_id, quote_comment_id }) }),

    toggleCommentLike: (commentId: number) =>
      request<{ comment_id: number; liked: boolean; likes_count: number }>(`/comments/${commentId}/like`, { method: 'POST' }),

    markSolution: (commentId: number) =>
      request<{ comment_id: number; is_solution: boolean }>(`/comments/${commentId}/solution`, { method: 'POST' }),
  },

  users: {
    search: (q: string) => request<{ items: User[] }>(`/users/search?q=${encodeURIComponent(q)}`),

    updateMe: (body: { display_name?: string; bio?: string; avatar_url?: string }) =>
      request<{ user: User }>('/users/me', { method: 'PATCH', body: JSON.stringify(body) }),

    getUser: (id: number) => request<{ user: User; posts: PaginatedPosts }>(`/users/${id}`),

    getUserPosts: (id: number, cursor?: number) => {
      const qs = cursor ? `?cursor=${cursor}` : '';
      return request<PaginatedPosts>(`/users/${id}/posts${qs}`);
    },

    toggleFollow: (id: number) => request<{ user_id: number; following: boolean; followers_count: number }>(`/users/${id}/follow`, { method: 'POST' }),

    toggleAuthorNotifications: (id: number) =>
      request<{ author_id: number; notifications: boolean }>(`/users/${id}/notify`, { method: 'POST' }),

    setRole: (id: number, role: string) => request<{ user_id: number; role: string }>(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),

    getBookmarks: (cursor?: number) => {
      const qs = cursor ? `?cursor=${cursor}` : '';
      return request<PaginatedPosts>(`/users/me/bookmarks${qs}`);
    },
  },

  tags: {
    list: (params?: { q?: string; communities?: boolean; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.communities) qs.set('communities', '1');
      if (params?.limit) qs.set('limit', String(params.limit));
      return request<{ items: Tag[] }>(`/tags?${qs.toString()}`);
    },
    popular: (limit = 10) => request<{ items: Tag[] }>(`/tags/popular?limit=${limit}`),
  },

  communities: {
    list: (params?: { q?: string; scope?: 'my'; cursor?: number }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.scope) qs.set('scope', params.scope);
      if (params?.cursor) qs.set('cursor', String(params.cursor));
      return request<PaginatedCommunities>(`/communities?${qs.toString()}`);
    },
    my: () => request<{ items: { id: number; tag_id: number; tag_name: string; avatar_url: string | null }[] }>('/communities/my'),
    get: (id: number) => request<{ community: Community }>(`/communities/${id}`),
    subscribe: (id: number) => request<{ community_id: number; is_subscribed: boolean }>(`/communities/${id}/subscribe`, { method: 'POST' }),
    unsubscribe: (id: number) => request<{ community_id: number; is_subscribed: boolean }>(`/communities/${id}/subscribe`, { method: 'DELETE' }),
    toggleNotify: (id: number) => request<{ community_id: number; notify_new_posts: boolean }>(`/communities/${id}/notify`, { method: 'POST' }),
    update: (id: number, body: { description?: string; rules?: string; avatar_url?: string }) =>
      request<{ community: Community }>(`/communities/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    setKeepers: (id: number, keeper_ids: number[]) =>
      request<{ community: Community }>(`/communities/${id}/keepers`, { method: 'PATCH', body: JSON.stringify({ keeper_ids }) }),

    // Админ
    listCandidates: (status: 'pending' | 'approved' | 'rejected' = 'pending') =>
      request<{ items: CommunityCandidate[] }>(`/admin/community-candidates?status=${status}`),
    approveCandidate: (id: number, body?: { keeper_ids?: number[]; description?: string; rules?: string; avatar_url?: string }) =>
      request<{ community: Community }>(`/admin/community-candidates/${id}/approve`, { method: 'POST', body: JSON.stringify(body || {}) }),
    rejectCandidate: (id: number) =>
      request<{ rejected: boolean; id: number }>(`/admin/community-candidates/${id}/reject`, { method: 'POST' }),
    triggerCrystallization: () =>
      request<{ created: any[] }>('/admin/crystallization/check', { method: 'POST' }),

    // В блок communities (добавь в конец):
  togglePin: (communityId: number, postId: number) =>
    request<{ post_id: number; is_pinned: boolean }>(`/communities/${communityId}/pin/${postId}`, { method: 'POST' }),
  inviteKeeper: (communityId: number, username: string) =>
    request<{ ok: boolean }>(`/communities/${communityId}/invite-keeper`, { method: 'POST', body: JSON.stringify({ username }) }),
  removeKeeper: (communityId: number, userId: number) =>
    request<{ ok: boolean }>(`/communities/${communityId}/keepers/${userId}`, { method: 'DELETE' }),
  getReports: (communityId: number) =>
    request<{ items: Report[] }>(`/communities/${communityId}/reports`),

  },

  moderation: {
    createReport: (body: { target_type: 'post' | 'comment' | 'user' | 'community'; target_id: number; reason: string }) =>
      request<{ report_id: number }>('/reports', { method: 'POST', body: JSON.stringify(body) }),
    listReports: (status: 'pending' | 'resolved' | 'rejected' = 'pending') =>
      request<{ items: Report[] }>(`/reports?status=${status}`),
    resolveReport: (id: number, body: { status: 'resolved' | 'rejected'; note?: string }) =>
      request<{ report_id: number; status: string }>(`/reports/${id}/resolve`, { method: 'POST', body: JSON.stringify(body) }),

    hidePost: (id: number, reason?: string) =>
      request<{ post_id: number; is_hidden: boolean }>(`/posts/${id}/hide`, { method: 'POST', body: JSON.stringify({ reason }) }),
    unhidePost: (id: number) =>
      request<{ post_id: number; is_hidden: boolean }>(`/posts/${id}/unhide`, { method: 'POST' }),
    hideComment: (id: number, reason?: string) =>
      request<{ comment_id: number; is_hidden: boolean }>(`/comments/${id}/hide`, { method: 'POST', body: JSON.stringify({ reason }) }),
    unhideComment: (id: number) =>
      request<{ comment_id: number; is_hidden: boolean }>(`/comments/${id}/unhide`, { method: 'POST' }),

    banUser: (userId: number, reason?: string) =>
      request<{ user_id: number; banned: boolean }>(`/admin/users/${userId}/ban`, { method: 'POST', body: JSON.stringify({ reason }) }),
    unbanUser: (userId: number) =>
      request<{ user_id: number; banned: boolean }>(`/admin/users/${userId}/ban`, { method: 'DELETE' }),
    listGlobalBans: () => request<{ items: any[] }>('/admin/global-bans'),

    banInCommunity: (communityId: number, userId: number, reason?: string) =>
      request<{ community_id: number; user_id: number; banned: boolean }>(`/communities/${communityId}/bans/${userId}`, { method: 'POST', body: JSON.stringify({ reason }) }),
    unbanInCommunity: (communityId: number, userId: number) =>
      request<{ community_id: number; user_id: number; banned: boolean }>(`/communities/${communityId}/bans/${userId}`, { method: 'DELETE' }),
    listCommunityBans: (communityId: number) => request<{ items: any[] }>(`/communities/${communityId}/bans`),

    createAppeal: (body: { target_type: 'post_ban' | 'user_ban'; target_id: number; text: string }) =>
      request<{ appeal_id: number }>('/appeals', { method: 'POST', body: JSON.stringify(body) }),
    listAppeals: (status: 'pending' | 'resolved' | 'rejected' = 'pending') =>
      request<{ items: Appeal[] }>(`/appeals?status=${status}`),
    resolveAppeal: (id: number, body: { approve: boolean; note?: string }) =>
      request<{ appeal_id: number; status: string }>(`/appeals/${id}/resolve`, { method: 'POST', body: JSON.stringify(body) }),
    
    createReportAppeal: (report_id: number, text: string) =>
    request<{ appeal_id: number }>('/report-appeals', { method: 'POST', body: JSON.stringify({ report_id, text }) }),
  listReportAppeals: (status = 'pending') =>
    request<{ items: any[] }>(`/report-appeals?status=${status}`),
  resolveReportAppeal: (id: number, approve: boolean) =>
    request<{ appeal_id: number; status: string }>(`/report-appeals/${id}/resolve`, { method: 'POST', body: JSON.stringify({ approve }) }),
},
  // Новый блок admin (добавь после moderation):
  admin: {
    listUsers: () => request<{ items: User[] }>('/admin/users'),
    setRole: (userId: number, role: string) => request<{ user_id: number; role: string }>(`/admin/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    deleteUser: (userId: number) => request<{ deleted: boolean }>(`/admin/users/${userId}`, { method: 'DELETE' }),
    listCommunities: () => request<{ items: any[] }>('/admin/communities'),
    disbandCommunity: (id: number) => request<{ disbanded: boolean }>(`/admin/communities/${id}`, { method: 'DELETE' }),
    getModStats: () => request<{ items: any[] }>('/admin/mod-stats'),
    createUser: (data: { username: string; email: string; password?: string; display_name?: string; role: string }) =>
    request<{ user_id: number }>('/admin/users', { method: 'POST', body: JSON.stringify(data) }),
  },

  messages: {
    conversations: () => request<{ items: Conversation[]; total_unread: number }>('/conversations'),
    getConversation: (userId: number, params?: { before?: number; after?: number }) => {
      const qs = new URLSearchParams();
      if (params) {
        if (params.before) qs.set('before', String(params.before));
        if (params.after) qs.set('after', String(params.after));
      }
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';
      return request<{ conversation_id: number | null; user: User; messages: Message[]; has_more: boolean }>(`/conversations/${userId}${queryStr}`);
    },
    sendMessage: (recipient_id: number, text: string) =>
      request<{ message: Message }>('/messages', { method: 'POST', body: JSON.stringify({ recipient_id, text }) }),
    markRead: (messageId: number) => request<{ marked: number; up_to_id: number }>(`/messages/${messageId}/read`, { method: 'POST' }),
    unreadCount: () => request<{ unread: number }>('/messages/unread'),
  },

  notifications: {
    list: (cursor?: number) => {
      const qs = cursor ? `?cursor=${cursor}` : '';
      return request<PaginatedNotifications>(`/notifications${qs}`);
    },
    unread: () => request<{ unread: number }>('/notifications/unread'),
    markRead: (id: number) => request<{ notification_id: number; read: boolean }>(`/notifications/${id}/read`, { method: 'POST' }),
    markAllRead: () => request<{ marked: number }>('/notifications/read-all', { method: 'POST' }),
  },

  system: {
    messages: (before?: number) => {
      const qs = before ? `?before=${before}` : '';
      return request<{ user: any; messages: SystemMessage[]; has_more: boolean }>(`/system/messages${qs}`);
    },
    markRead: () => request<{ marked: number }>('/system/messages/read', { method: 'POST' }),
  },

  search: {
    global: (params: { q: string; sort?: 'relevance' | 'chrono'; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params.q) qs.set('q', params.q);
      if (params.sort) qs.set('sort', params.sort);
      if (params.limit) qs.set('limit', String(params.limit));
      return request<{ query: string; sort: string; items: any[] }>(`/search?${qs.toString()}`);
    },
  },
};