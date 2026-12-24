'use client';

import { useAuth } from '@/context/AuthProvider';
import { useEffect } from 'react';
import { Loading } from '@/components/ui';

export default function ProtectedRoute({ children, allowedRoles }) {
    const { user, profile, loading } = useAuth();

    useEffect(() => {
        if (loading) return;

        if (!user) {
            window.location.href = '/login';
            return;
        }

        if (profile && allowedRoles && !allowedRoles.includes(profile.role)) {
            // Yetkisiz rol — kendi paneline yönlendir
            const routes = { admin: '/admin', teacher: '/teacher', student: '/student' };
            window.location.href = routes[profile.role] || '/login';
        }
    }, [user, profile, loading, allowedRoles]);

    if (loading) return <Loading />;

    if (!user || !profile) return null;

    if (allowedRoles && !allowedRoles.includes(profile.role)) return null;

    return children;
}
