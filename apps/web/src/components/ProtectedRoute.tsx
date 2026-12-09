import { Navigate } from 'react-router-dom';
import { getAuth } from '../lib/api';

export function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: string[];
}) {
  const auth = getAuth();
  if (!auth) {
    return <Navigate to={roles?.includes('ADMIN') ? '/admin/login' : '/volunteer/login'} replace />;
  }
  if (roles && !roles.includes(auth.user.role)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
