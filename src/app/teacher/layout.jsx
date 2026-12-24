'use client';

import AppShell from '@/components/AppShell';

export default function TeacherLayout({ children }) {
    return <AppShell role="teacher">{children}</AppShell>;
}
