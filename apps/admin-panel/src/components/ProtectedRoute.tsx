import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAdminAuth } from '../hooks/useAdminAuth';
import { canAccessAdminPath } from '../services/adminAuth.service';

export const ProtectedRoute: React.FC = () => {
  const { admin, isLoading } = useAdminAuth();
  const location = useLocation();
  if (isLoading) return <div className="min-h-screen bg-black flex items-center justify-center p-6"><div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;
  if (!admin) return <Navigate to="/login" replace />;
  if (!canAccessAdminPath(admin, location.pathname)) return <Navigate to="/" replace />;
  return <Outlet />;
};
