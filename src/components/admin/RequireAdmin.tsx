import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAdminSessionState } from '../../lib/adminSession';

// The /admin pages are always behind the unlock. This is deliberately a real
// guard rather than only a conditional inside each page:
//
//   • Nothing renders until this device's remembered session has been checked, so
//     an unauthorised visitor never sees admin content, not even for one frame.
//   • /admin/availability-config redirects to /admin instead of rendering a
//     second copy of the unlock form, so there is one way in and one place to
//     get in.
//
// Enforcement does not depend on this. Every admin API authenticates each request
// server-side (netlify/functions/lib/admin-auth.ts) and rejects anything without a
// signed session, so the guard is about not showing the UI, not about trust.
//
// A note on what the server can and cannot do here: the remembered-device cookie
// is HttpOnly and scoped to Path=/.netlify/functions/admin-session, so the browser
// does not send it with a plain GET /admin document request. A Netlify-level rule
// on /admin therefore cannot tell an unlocked phone from a stranger and would
// bounce both. The gate that actually holds is per-request authentication plus
// this guard.

function Checking() {
  return (
    <div role="status" className="min-h-screen bg-dojo-black p-10 text-center text-sm text-gray-400">
      Checking admin access…
    </div>
  );
}

/** Children render only once an admin session is confirmed; otherwise /admin. */
export default function RequireAdmin({ children }: { children: ReactNode }) {
  const state = useAdminSessionState();
  const { pathname } = useLocation();

  if (state === 'checking') return <Checking />;
  if (state === 'locked' && pathname !== '/admin') return <Navigate to="/admin" replace />;
  return <>{children}</>;
}
