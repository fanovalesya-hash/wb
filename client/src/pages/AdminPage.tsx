import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api';
import type { User, Report, Appeal, CommunityCandidate } from '../types';

type Tab = 'reports' | 'appeals' | 'candidates' | 'bans' | 'users' | 'communities' | 'disputes' | 'stats';

export default function AdminPage() {
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('reports');

  // Данные
  const [reports, setReports] = useState<Report[]>([]);
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [candidates, setCandidates] = useState<CommunityCandidate[]>([]);
  const [bans, setBans] = useState<any[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [communities, setCommunities] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [stats, setStats] = useState<any[]>([]);

  // Модалки
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUserForm, setNewUserForm] = useState({ username: '', email: '', password: '', display_name: '', role: 'mod' });

  const [approvingCandidate, setApprovingCandidate] = useState<CommunityCandidate | null>(null);
  const [communityForm, setCommunityForm] = useState({ description: '', rules: '', avatar_url: '', keeperIds: '' });

  const loadMe = async () => {
    try {
      const data = await api.auth.me();
      setMe(data.user);
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  };

  const loadTab = async (t: Tab) => {
    try {
      if (t === 'reports') setReports((await api.moderation.listReports('pending')).items);
      if (t === 'appeals') setAppeals((await api.moderation.listAppeals('pending')).items);
      if (t === 'candidates') setCandidates((await api.communities.listCandidates('pending')).items);
      if (t === 'bans') setBans((await api.moderation.listGlobalBans()).items);
      if (t === 'users') setUsers((await api.admin.listUsers()).items);
      if (t === 'communities') setCommunities((await api.admin.listCommunities()).items);
      if (t === 'disputes') setDisputes((await api.moderation.listReportAppeals('pending')).items);
      if (t === 'stats') setStats((await api.admin.getModStats()).items);
    } catch (err: any) {
      alert(err.message);
    }
  };

  useEffect(() => { loadMe(); }, []);
  useEffect(() => { if (me) loadTab(tab); }, [tab, me]);

  if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Загрузка...</div>;
  if (!me || (me.role !== 'admin' && me.role !== 'mod')) return <Navigate to="/" replace />;

  const isAdmin = me.role === 'admin';

  // Действия
  const resolveReport = async (id: number, status: 'resolved' | 'rejected') => {
    if (!window.confirm(`Отметить жалобу как "${status}"?`)) return;
    try { await api.moderation.resolveReport(id, { status, note: 'Решение модератора' }); loadTab('reports'); } catch (e: any) { alert(e.message); }
  };

  const resolveAppeal = async (id: number, approve: boolean) => {
    if (!window.confirm(approve ? 'Одобрить апелляцию?' : 'Отклонить апелляцию?')) return;
    try { await api.moderation.resolveAppeal(id, { approve }); loadTab('appeals'); } catch (e: any) { alert(e.message); }
  };

  const resolveDispute = async (id: number, approve: boolean) => {
    if (!window.confirm(approve ? 'Одобрить спорную жалобу и скрыть контент?' : 'Оставить решение модера в силе?')) return;
    try { await api.moderation.resolveReportAppeal(id, approve); loadTab('disputes'); } catch (e: any) { alert(e.message); }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.admin.createUser(newUserForm);
      setShowCreateUser(false);
      setNewUserForm({ username: '', email: '', password: '', display_name: '', role: 'mod' });
      loadTab('users');
      alert('Пользователь создан!');
    } catch (e: any) { alert(e.message); }
  };

  const handleApproveCandidateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingCandidate) return;
    try {
      const keeper_ids = communityForm.keeperIds.split(',').map(id => Number(id.trim())).filter(id => id > 0);
      await api.communities.approveCandidate(approvingCandidate.id, {
        description: communityForm.description,
        rules: communityForm.rules,
        avatar_url: communityForm.avatar_url,
        keeper_ids: keeper_ids.length > 0 ? keeper_ids : undefined,
      });
      setApprovingCandidate(null);
      setCommunityForm({ description: '', rules: '', avatar_url: '', keeperIds: '' });
      loadTab('candidates');
      alert('Сообщество успешно создано!');
    } catch (e: any) { alert(e.message); }
  };

  const handleRejectCandidate = async (id: number) => {
    if (!window.confirm('Отклонить кандидата?')) return;
    try { await api.communities.rejectCandidate(id); loadTab('candidates'); } catch (e: any) { alert(e.message); }
  };

  const handleUnban = async (userId: number) => {
    if (!window.confirm('Разбанить пользователя?')) return;
    try { await api.moderation.unbanUser(userId); loadTab('bans'); } catch (e: any) { alert(e.message); }
  };

  const changeUserRole = async (userId: number, role: string) => {
    if (!window.confirm(`Сменить роль на ${role}?`)) return;
    try { await api.admin.setRole(userId, role); loadTab('users'); } catch (e: any) { alert(e.message); }
  };

  const banUser = async (userId: number) => {
    const reason = window.prompt('Причина бана:');
    if (reason === null) return;
    try { await api.moderation.banUser(userId, reason); loadTab('users'); } catch (e: any) { alert(e.message); }
  };

  const disbandCommunity = async (id: number) => {
    if (!window.confirm('Расформировать сообщество? Посты останутся без тега.')) return;
    try { await api.admin.disbandCommunity(id); loadTab('communities'); } catch (e: any) { alert(e.message); }
  };

  const tabStyle = (t: Tab) => ({
    padding: '10px 15px', background: 'none', border: 'none', borderBottom: tab === t ? '3px solid #1da1f2' : '3px solid transparent',
    color: tab === t ? '#1da1f2' : '#657786', fontWeight: 'bold' as const, cursor: 'pointer',
  });

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '20px' }}>
      <h2>Панель управления</h2>
      
      {/* Меню вкладок */}
      <div style={{ display: 'flex', borderBottom: '1px solid #e1e8ed', marginBottom: '20px', flexWrap: 'wrap' }}>
        <button onClick={() => setTab('reports')} style={tabStyle('reports')}>Глобальные жалобы</button>
        <button onClick={() => setTab('appeals')} style={tabStyle('appeals')}>Апелляции</button>
        <button onClick={() => setTab('disputes')} style={tabStyle('disputes')}>Спорные жалобы</button>
        <button onClick={() => setTab('stats')} style={tabStyle('stats')}>Статистика модеров</button>
        {isAdmin && <button onClick={() => setTab('users')} style={tabStyle('users')}>Пользователи</button>}
        {isAdmin && <button onClick={() => setTab('communities')} style={tabStyle('communities')}>Сообщества</button>}
        {isAdmin && <button onClick={() => setTab('candidates')} style={tabStyle('candidates')}>Кандидаты</button>}
        {isAdmin && <button onClick={() => setTab('bans')} style={tabStyle('bans')}>Баны</button>}
      </div>

      {/* Вкладка Жалобы */}
      {tab === 'reports' && (
        <div>
          {reports.length === 0 ? <p>Нет активных жалоб.</p> : reports.map(r => (
            <div key={r.id} style={{ background: '#fff', padding: '15px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontWeight: 'bold' }}>Жалоба #{r.id} на {r.target_type} (ID: {r.target_id})</span>
                {r.reporter ? <Link to={`/profile/${r.reporter.id}`} style={{ color: '#1da1f2' }}>от @{r.reporter.username}</Link> : <span>от неизвестного</span>}
              </div>
              <p style={{ margin: '0 0 15px 0', fontSize: '14px' }}>{r.reason}</p>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => resolveReport(r.id, 'resolved')} style={{ padding: '6px 12px', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Принять (скрыть)</button>
                <button onClick={() => resolveReport(r.id, 'rejected')} style={{ padding: '6px 12px', background: '#e1e8ed', color: '#14171a', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Отклонить</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Вкладка Апелляции */}
      {tab === 'appeals' && (
        <div>
          {appeals.length === 0 ? <p>Нет активных апелляций.</p> : appeals.map(a => (
            <div key={a.id} style={{ background: '#fff', padding: '15px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontWeight: 'bold' }}>Апелляция на {a.target_type === 'user_ban' ? 'бан' : `скрытие поста #${a.target_id}`}</span>
                {a.user ? <Link to={`/profile/${a.user.id}`} style={{ color: '#1da1f2' }}>от @{a.user.username}</Link> : <span>от неизвестного</span>}
              </div>
              <p style={{ margin: '0 0 15px 0', fontSize: '14px' }}>{a.text}</p>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => resolveAppeal(a.id, true)} style={{ padding: '6px 12px', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Одобрить</button>
                <button onClick={() => resolveAppeal(a.id, false)} style={{ padding: '6px 12px', background: '#ff4d4d', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Отклонить</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Вкладка Спорные жалобы */}
      {tab === 'disputes' && (
        <div>
          {disputes.length === 0 ? <p>Нет спорных жалоб.</p> : disputes.map(d => (
            <div key={d.id} style={{ background: '#fff', padding: '15px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>Оспаривание от @{d.u_username}</div>
              <div style={{ fontSize: '13px', color: '#657786', marginBottom: '10px' }}>
                Модератор @{d.mod_username || 'Неизвестен'} отклонил жалобу на {d.target_type} #{d.target_id}.<br/>
                Причина отклонения: {d.report_reason}
              </div>
              <p style={{ fontSize: '14px', margin: '0 0 15px 0', background: '#f5f8fa', padding: '10px', borderRadius: '6px' }}>
                Аргумент пользователя: <b>{d.text}</b>
              </p>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => resolveDispute(d.id, true)} style={{ padding: '6px 12px', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Одобрить (скрыть контент)</button>
                <button onClick={() => resolveDispute(d.id, false)} style={{ padding: '6px 12px', background: '#e1e8ed', color: '#14171a', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Оставить решение модера</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Вкладка Статистика */}
      {tab === 'stats' && (
        <div style={{ background: '#fff', borderRadius: '8px', border: '1px solid #e1e8ed', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead style={{ background: '#f5f8fa', textAlign: 'left' }}>
              <tr>
                <th style={{ padding: '10px' }}>Модератор</th>
                <th style={{ padding: '10px' }}>Сообщество</th>
                <th style={{ padding: '10px' }}>Скрыто контента</th>
                <th style={{ padding: '10px' }}>Оспорено решений</th>
                <th style={{ padding: '10px' }}>Одобрено апелляций (%)</th>
              </tr>
            </thead>
            <tbody>
              {stats.map(s => (
                <tr key={s.id + '_' + s.community_id} style={{ borderTop: '1px solid #e1e8ed' }}>
                  <td style={{ padding: '10px' }}>@{s.username}</td>
                  <td style={{ padding: '10px' }}>#{s.tag_name}</td>
                  <td style={{ padding: '10px' }}>{s.deletions}</td>
                  <td style={{ padding: '10px' }}>{s.disputes}</td>
                  <td style={{ padding: '10px', color: s.approve_ratio < 50 ? 'red' : 'green', fontWeight: 'bold' }}>
                    {s.approve_ratio}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Вкладка Пользователи (Админ) */}
      {tab === 'users' && isAdmin && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px' }}>
            <button onClick={() => setShowCreateUser(true)} style={{ padding: '10px 20px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
              + Создать аккаунт
            </button>
          </div>
          <div style={{ background: '#fff', borderRadius: '8px', border: '1px solid #e1e8ed', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead style={{ background: '#f5f8fa', textAlign: 'left' }}>
                <tr><th style={{ padding: '10px' }}>Никнейм</th><th style={{ padding: '10px' }}>Роль</th><th style={{ padding: '10px' }}>Статус</th><th style={{ padding: '10px' }}>Действия</th></tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} style={{ borderTop: '1px solid #e1e8ed' }}>
                    <td style={{ padding: '10px' }}><Link to={`/profile/${u.id}`}>{u.username}</Link></td>
                    <td style={{ padding: '10px' }}>{u.role}</td>
                    <td style={{ padding: '10px', color: u.is_banned ? 'red' : 'green' }}>{u.is_banned ? 'Забанен' : 'Активен'}</td>
                    <td style={{ padding: '10px', display: 'flex', gap: '5px' }}>
                      <select value={u.role} onChange={e => changeUserRole(u.id, e.target.value)} style={{ padding: '4px', borderRadius: '4px' }}>
                        <option value="user">Пользователь</option>
                        <option value="mod">Модер*</option>
                        <option value="admin">Админ</option>
                      </select>
                      {u.is_banned ? (
                        <button onClick={() => handleUnban(u.id)} style={{ padding: '4px 8px', background: '#e1e8ed', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Разбанить</button>
                      ) : (
                        <button onClick={() => banUser(u.id)} style={{ padding: '4px 8px', background: '#ff4d4d', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Забанить</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Вкладка Сообщества (Админ) */}
      {tab === 'communities' && isAdmin && (
        <div style={{ background: '#fff', borderRadius: '8px', border: '1px solid #e1e8ed', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead style={{ background: '#f5f8fa', textAlign: 'left' }}>
              <tr><th style={{ padding: '10px' }}>Тег</th><th style={{ padding: '10px' }}>Подписчики</th><th style={{ padding: '10px' }}>Посты</th><th style={{ padding: '10px' }}>Действия</th></tr>
            </thead>
            <tbody>
              {communities.map(c => (
                <tr key={c.id} style={{ borderTop: '1px solid #e1e8ed' }}>
                  <td style={{ padding: '10px' }}><Link to={`/communities/${c.id}`}>#{c.tag_name}</Link></td>
                  <td style={{ padding: '10px' }}>{c.subscribers_count}</td>
                  <td style={{ padding: '10px' }}>{c.posts_count}</td>
                  <td style={{ padding: '10px' }}>
                    <button onClick={() => disbandCommunity(c.id)} style={{ padding: '4px 8px', background: '#ff4d4d', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Расформировать</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Вкладка Кандидаты */}
      {tab === 'candidates' && isAdmin && (
        <div>
          {candidates.length === 0 ? <p>Нет кандидатов.</p> : candidates.map(c => (
            <div key={c.id} style={{ background: '#fff', padding: '15px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #e1e8ed' }}>
              <div style={{ fontWeight: 'bold', fontSize: '18px', marginBottom: '5px' }}>#{c.tag_name}</div>
              <div style={{ color: '#657786', fontSize: '14px', marginBottom: '15px' }}>Уникальных авторов за 30 дней: {c.unique_authors_count}</div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => setApprovingCandidate(c)} style={{ padding: '6px 12px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Настроить и создать</button>
                <button onClick={() => handleRejectCandidate(c.id)} style={{ padding: '6px 12px', background: '#e1e8ed', color: '#14171a', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Отклонить</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Вкладка Баны */}
      {tab === 'bans' && isAdmin && (
        <div>
          {bans.length === 0 ? <p>Нет забаненных.</p> : bans.map((b, i) => (
            <div key={i} style={{ background: '#fff', padding: '15px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #e1e8ed', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 'bold' }}>@{b.username}</div>
                <div style={{ fontSize: '13px', color: '#657786' }}>Причина: {b.reason || 'Не указана'} | Забанил: @{b.by_username}</div>
              </div>
              <button onClick={() => handleUnban(b.user_id)} style={{ padding: '6px 12px', background: '#e1e8ed', color: '#14171a', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Разбанить</button>
            </div>
          ))}
        </div>
      )}

      {/* МОДАЛКА: СОЗДАНИЕ ПОЛЬЗОВАТЕЛЯ */}
      {showCreateUser && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form onSubmit={handleCreateUser} style={{ background: '#fff', padding: '20px', borderRadius: '12px', width: '400px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ margin: 0 }}>Новый аккаунт</h3>
            <input required placeholder="Логин (username)" value={newUserForm.username} onChange={e => setNewUserForm({ ...newUserForm, username: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            <input required placeholder="Email" type="email" value={newUserForm.email} onChange={e => setNewUserForm({ ...newUserForm, email: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            <input required placeholder="Пароль" type="password" value={newUserForm.password} onChange={e => setNewUserForm({ ...newUserForm, password: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            <input placeholder="Отображаемое имя" value={newUserForm.display_name} onChange={e => setNewUserForm({ ...newUserForm, display_name: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            <select value={newUserForm.role} onChange={e => setNewUserForm({ ...newUserForm, role: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }}>
              <option value="user">Пользователь</option>
              <option value="mod">Модер*</option>
              <option value="admin">Админ</option>
            </select>
            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              <button type="submit" style={{ flex: 1, padding: '10px', background: '#1da1f2', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Создать</button>
              <button type="button" onClick={() => setShowCreateUser(false)} style={{ padding: '10px', background: '#e1e8ed', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Отмена</button>
            </div>
          </form>
        </div>
      )}

      {/* МОДАЛКА: НАСТРОЙКА СООБЩЕСТВА */}
      {approvingCandidate && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form onSubmit={handleApproveCandidateSubmit} style={{ background: '#fff', padding: '20px', borderRadius: '12px', width: '500px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 style={{ margin: 0 }}>Формирование #{approvingCandidate.tag_name}</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#657786' }}>Настройте сообщество перед его созданием.</p>
            
            <input placeholder="Ссылка на аватарку (URL)" value={communityForm.avatar_url} onChange={e => setCommunityForm({ ...communityForm, avatar_url: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            
            <textarea placeholder="Описание сообщества" rows={3} value={communityForm.description} onChange={e => setCommunityForm({ ...communityForm, description: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            
            <textarea placeholder="Правила сообщества" rows={4} value={communityForm.rules} onChange={e => setCommunityForm({ ...communityForm, rules: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            
            <input placeholder="ID хранителей через запятую (опционально)" value={communityForm.keeperIds} onChange={e => setCommunityForm({ ...communityForm, keeperIds: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #ccc' }} />
            <small style={{ color: '#657786' }}>Если оставить пустым, система сама выберет топ-3 активных авторов.</small>

            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              <button type="submit" style={{ flex: 1, padding: '10px', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Создать сообщество</button>
              <button type="button" onClick={() => setApprovingCandidate(null)} style={{ padding: '10px', background: '#e1e8ed', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Отмена</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}