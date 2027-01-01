import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ role, roles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-full border-4 border-sage-200 border-t-sage-600 animate-spin mx-auto" />
          <p className="text-sage-700 font-semibold">Đang tải An Lão AI...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const allowed = roles || (role ? [role] : null);
  if (allowed && !allowed.includes(user.role)) {
    return <Navigate to={user.role === 'elderly' ? '/elderly' : '/admin'} replace />;
  }

  return children;
}
