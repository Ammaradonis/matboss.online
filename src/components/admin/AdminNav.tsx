import { Link, useLocation } from 'react-router-dom';
import { lockAdmin, useAdminUnlocked } from '../../lib/adminSession';

const LINKS = [
  { to: '/admin', label: 'Reports & alerts' },
  { to: '/admin/availability-config', label: 'Availability' },
];

export default function AdminNav() {
  const { pathname } = useLocation();
  const unlocked = useAdminUnlocked();

  return (
    <nav className="mb-6 flex flex-wrap items-center gap-2 rounded-[1.5rem] border border-white/10 bg-black/30 p-2 backdrop-blur-xl">
      <span className="px-3 text-[11px] font-mono uppercase tracking-[0.35em] text-dojo-gold">MatBoss Admin</span>
      <div className="flex flex-1 flex-wrap gap-1">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className={`rounded-xl px-3 py-2 text-sm transition-colors ${
              pathname === link.to ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            {link.label}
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
