import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { fullName } from '../lib/format';
import Icon from './Icon';

export function Logo({ light }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0"><rect width="32" height="32" rx="8" fill={light ? '#fff' : '#1f3b57'} /><path d="M7 21c3-6 5-10 7-10s-1 9 2 9 3-7 5-7 1 6 4 6" fill="none" stroke={light ? '#1f3b57' : '#fff'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className={`text-lg font-semibold tracking-tight ${light ? 'text-white' : 'text-brand-800'}`}>SignFlow</span>
    </Link>
  );
}

export function LangToggle({ className = '' }) {
  const { lang, setLang } = useI18n();
  return (
    <button className={`btn-ghost btn-sm ${className}`} onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} title="Language">
      <Icon name="globe" className="h-4 w-4" /> {lang === 'en' ? 'العربية' : 'English'}
    </button>
  );
}

export default function Layout() {
  const { user, logout, isAdmin, isFaculty, isStudent } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [inboxCount, setInboxCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    let alive = true;
    const load = () => {
      api.get('/notifications').then((r) => alive && setUnread(r.data.unread)).catch(() => {});
      if (isFaculty || isAdmin) api.get('/inbox').then((r) => alive && setInboxCount(r.data.length)).catch(() => {});
    };
    load();
    const id = setInterval(load, 30000);
    return () => { alive = false; clearInterval(id); };
  }, [location.pathname, isFaculty, isAdmin]);

  const sections = [
    { items: [{ to: '/', icon: 'home', label: t('dashboard'), end: true }] },
    isStudent && { items: [
      { to: '/new', icon: 'plus', label: t('newRequest') },
      { to: '/requests', icon: 'list', label: t('myRequests') },
    ] },
    (isFaculty || isAdmin) && { items: [
      { to: '/inbox', icon: 'inbox', label: t('inbox'), count: inboxCount },
      { to: '/signature', icon: 'pen', label: t('mySignature') },
      { to: '/delegation', icon: 'swap', label: t('delegation') },
    ] },
    isAdmin && { title: t('administration'), items: [
      { to: '/admin/requests', icon: 'list', label: t('allRequests') },
      { to: '/admin/users', icon: 'users', label: t('users') },
      { to: '/admin/departments', icon: 'building', label: t('departments') },
      { to: '/admin/forms', icon: 'file', label: t('forms') },
      { to: '/admin/workflows', icon: 'flow', label: t('workflows') },
      { to: '/admin/reports', icon: 'chart', label: t('reports') },
      { to: '/admin/audit', icon: 'shield', label: t('auditTrail') },
    ] },
    { items: [
      { to: '/notifications', icon: 'bell', label: t('notifications'), count: unread },
      { to: '/check', icon: 'qr', label: t('verifyDocument') },
    ] },
  ].filter(Boolean);

  const nav = (
    <nav className="flex flex-col gap-5">
      {sections.map((s, i) => (
        <div key={i}>
          {s.title && <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-brand-200/70">{s.title}</div>}
          <div className="flex flex-col gap-0.5">
            {s.items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.end}
                className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${isActive ? 'bg-white/15 font-medium text-white' : 'text-brand-100 hover:bg-white/10 hover:text-white'}`}>
                <Icon name={it.icon} className="h-[18px] w-[18px]" />
                <span className="flex-1">{it.label}</span>
                {it.count > 0 && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-brand-900">{it.count}</span>}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 start-0 z-40 flex w-64 shrink-0 transform flex-col bg-brand-800 px-4 py-5 transition-transform lg:sticky lg:top-0 lg:h-screen lg:!translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full'}`}>
        <div className="mb-8 px-2"><Logo light /></div>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        <div className="mt-4 border-t border-white/10 pt-4">
          <Link to="/profile" className="flex items-center gap-3 rounded-lg px-2 py-2 text-brand-100 hover:bg-white/10">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold text-white">{user?.full_name?.[0]}</div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-white">{fullName(user)}</div>
              <div className="truncate text-xs text-brand-200">{user?.email}</div>
            </div>
          </Link>
          <button className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-brand-100 hover:bg-white/10" onClick={() => { logout(); navigate('/login'); }}>
            <Icon name="logout" className="h-[18px] w-[18px]" /> {t('logout')}
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-2">
            <button className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen(true)} aria-label="Menu"><Icon name="menu" /></button>
            <div className="lg:hidden"><Logo /></div>
          </div>
          <div className="flex items-center gap-1">
            <LangToggle />
            <Link to="/notifications" className="btn-ghost btn-sm relative" aria-label={t('notifications')}>
              <Icon name="bell" />
              {unread > 0 && <span className="absolute end-1 top-1 h-2 w-2 rounded-full bg-red-500" />}
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
