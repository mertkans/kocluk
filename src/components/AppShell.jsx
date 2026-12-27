'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { InstallBanner, InstallMenuItem } from '@/components/InstallApp';

const MENUS = {
    admin: [
        { href: '/admin', label: 'Ana Sayfa', exact: true },
        { href: '/admin/users', label: 'Kullanıcılar' },
    ],
    teacher: [
        { href: '/teacher', label: 'Ana Sayfa', exact: true },
        { href: '/teacher/agenda', label: 'Ajanda' },
        { href: '/teacher/students', label: 'Öğrenciler' },
        { href: '/teacher/assignments', label: 'Ödevler' },
        { href: '/teacher/mistakes', label: 'Hata Defteri' },
        { href: '/teacher/payments', label: 'Ödemeler' },
        {
            label: 'Tanımlar',
            items: [
                { href: '/teacher/classes', label: 'Sınıflar' },
                { href: '/teacher/topics', label: 'Konular' },
                { href: '/teacher/answer-keys', label: 'Cevap Anahtarları' },
            ],
        },
    ],
    student: [
        { href: '/student', label: 'Ödevlerim', exact: true, also: '/student/assignments' },
        { href: '/student/mistakes', label: 'Hata Defterim' },
        { href: '/student/agenda', label: 'Ajandam' },
    ],
};

const isCurrent = (item, pathname) => {
    if (item.items) return item.items.some((sub) => isCurrent(sub, pathname));
    if (item.also && pathname.startsWith(item.also)) return true;
    return item.exact ? pathname === item.href : pathname.startsWith(item.href);
};

const linkColor = (current) => (current ? 'text-brand-text' : 'text-ink hover:text-brand-text');

function Dropdown({ item, pathname }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return;
        const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <li ref={ref} className="relative">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className={`flex items-center gap-1 px-[9px] py-3 whitespace-nowrap ${linkColor(isCurrent(item, pathname))}`}
            >
                {item.label}
                <Icon name="down" size={18} />
            </button>
            {open && (
                <ul className="absolute top-full right-0 z-40 min-w-[230px] bg-surface-raised py-2 shadow-sm">
                    {item.items.map((sub) => (
                        <li key={sub.href}>
                            <Link
                                href={sub.href}
                                onClick={() => setOpen(false)}
                                aria-current={isCurrent(sub, pathname) ? 'page' : undefined}
                                className={`block px-5 py-2 ${linkColor(isCurrent(sub, pathname))}`}
                            >
                                {sub.label}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}

function Header() {
    const { profile, signOut } = useAuth();
    const pathname = usePathname();
    const [mobileOpen, setMobileOpen] = useState(false);

    const menu = MENUS[profile.role] || [];
    const flat = menu.flatMap((item) => item.items || [item]);

    return (
        <header className="relative z-30 bg-surface-raised">
            <div className="mx-auto flex h-[79px] max-w-[1338px] items-center justify-between gap-6 px-4 sm:px-6">
                <Link href="/" className="shrink-0" aria-label="dersi.tr ana sayfa">
                    <Image src="/dersi-logo.png" alt="dersi.tr" width={500} height={130} priority className="h-12 w-auto sm:h-[58px]" />
                </Link>

                <nav aria-label="Ana menü" className="hidden items-center xl:flex">
                    <ul className="flex items-center font-display text-nav">
                        {menu.map((item) =>
                            item.items ? (
                                <Dropdown key={item.label} item={item} pathname={pathname} />
                            ) : (
                                <li key={item.href}>
                                    <Link
                                        href={item.href}
                                        aria-current={isCurrent(item, pathname) ? 'page' : undefined}
                                        className={`block px-[9px] py-3 whitespace-nowrap ${linkColor(isCurrent(item, pathname))}`}
                                    >
                                        {item.label}
                                    </Link>
                                </li>
                            )
                        )}
                    </ul>
                    <div className="ml-4 flex items-center gap-4 border-l border-border-strong pl-5">
                        <span className={`truncate ${menu.length > 5 ? 'max-w-[120px] max-[1365px]:hidden' : 'max-w-[170px]'}`} title={profile.name}>{profile.name}</span>
                        <button type="button" onClick={signOut} className="link whitespace-nowrap">Çıkış yap</button>
                    </div>
                </nav>

                <button
                    type="button"
                    onClick={() => setMobileOpen(!mobileOpen)}
                    aria-expanded={mobileOpen}
                    aria-label={mobileOpen ? 'Menüyü kapat' : 'Menüyü aç'}
                    className="-mr-2 rounded-button p-2.5 text-ink xl:hidden"
                >
                    <Icon name={mobileOpen ? 'close' : 'menu'} size={24} />
                </button>
            </div>

            {mobileOpen && (
                <nav aria-label="Ana menü" className="absolute inset-x-0 top-full border-t border-border bg-surface-raised px-4 pt-2 pb-6 shadow-sm sm:px-6 xl:hidden">
                    <ul className="font-display text-nav">
                        {flat.map((item) => (
                            <li key={item.href}>
                                <Link
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    aria-current={isCurrent(item, pathname) ? 'page' : undefined}
                                    className={`block py-2.5 ${linkColor(isCurrent(item, pathname))}`}
                                >
                                    {item.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                    <InstallMenuItem />
                    <div className="mt-3 flex items-center justify-between gap-4 border-t border-border pt-4">
                        <span className="truncate">{profile.name}</span>
                        <button type="button" onClick={signOut} className="link whitespace-nowrap">Çıkış yap</button>
                    </div>
                </nav>
            )}
        </header>
    );
}

export default function AppShell({ role, children }) {
    const pathname = usePathname();
    return (
        <ProtectedRoute allowedRoles={[role]}>
            <div className="flex min-h-dvh flex-col">
                <Header />
                <main className="grow px-4 pt-8 pb-20 sm:px-6 sm:pt-12">{children}</main>
                {pathname === `/${role}` && <InstallBanner />}
            </div>
        </ProtectedRoute>
    );
}
