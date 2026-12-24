import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { lockAdmin, useAdminUnlocked } from '../../lib/adminSession';
import { useUnreadCount } from '../../lib/notificationsApi';

const LINKS = [
  { to: '/admin', label: 'Reports & alerts' },
  { to: '/admin/notifications', label: 'Notifications', unread: true },
  { to: '/admin/monitors', label: 'Monitors' },
  { to: '/admin/notification-settings', label: 'Alert settings' },
  { to: '/admin/availability-config', label: 'Availability' },
  { to: '/admin/christmas', label: 'Christmas looks' },
];

export default function AdminNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const unlocked = useAdminUnlocked();
  const unread = useUnreadCount();

  // A tapped notification opens its alert in the app that is already open.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const url = event.data?.type === 'admin-open' ? event.data.url : null;
      if (typeof url === 'string' && url.startsWith('/admin')) navigate(url);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate]);

  return (
    <nav aria-label="Admin" className="mb-6 flex flex-wrap items-center gap-2 rounded-[1.5rem] border border-white/10 bg-black/30 p-2 backdrop-blur-xl">
      <span className="w-full px-3 pt-1 text-[11px] font-mono uppercase tracking-[0.35em] text-dojo-gold sm:w-auto sm:pt-0">MatBoss Admin</span>
      <div className="flex flex-1 flex-wrap gap-1">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            aria-current={pathname === link.to ? 'page' : undefined}
            className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-dojo-gold ${
              pathname === link.to ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            {link.label}
            {link.unread && unread !== null && unread > 0 && (
              <span className="rounded-full bg-dojo-red px-1.5 py-0.5 text-[10px] font-mono leading-none text-white" aria-label={`${unread} unread`}>
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </Link>
        ))}
      </div>
      {unlocked && (
        <button
          type="button"
          onClick={lockAdmin}
          className="rounded-xl px-3 py-2 text-xs font-mono uppercase tracking-[0.2em] text-gray-400 transition-colors hover:text-red-300"
        >
          Lock
        </button>
      )}
    </nav>
  );
}
