'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

const AuthContext = createContext({});

export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!supabase) {
            console.error('Supabase client is not initialized. Check your environment variables.');
            setLoading(false);
            return;
        }

        // onAuthStateChange INITIAL_SESSION event'i ile oturumu otomatik algıla
        // getSession() kullanmıyoruz çünkü navigator.locks sorununa neden oluyordu
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            async (event, session) => {
                try {
                    if (session?.user) {
                        setUser(session.user);
                        // Profile fetch'i setTimeout ile yaparak Supabase auth flow'unu engellememesini sağla
                        setTimeout(async () => {
                            await fetchProfile(session.user.id);
                            setLoading(false);
                        }, 0);
                    } else {
                        setUser(null);
                        setProfile(null);
                        setLoading(false);
                    }
                } catch (err) {
                    console.error('Auth state change error:', err);
                    setLoading(false);
                }
            }
        );

        // Güvenlik ağı: 10 saniye içinde hiçbir auth event gelmezse loading'i kapat
        const safetyTimer = setTimeout(() => {
            setLoading((prev) => {
                if (prev) {
                    console.warn('Auth safety timeout triggered — no auth event received within 10s');
                }
                return false;
            });
        }, 10000);

        return () => {
            subscription.unsubscribe();
            clearTimeout(safetyTimer);
        };
    }, []);

    const fetchProfile = async (userId) => {
        try {
            const { data, error } = await supabase
                .from('users')
                .select('*')
                .eq('id', userId)
                .single();
            if (error) {
                console.error('Profile fetch error:', error);
            }
            setProfile(data);
        } catch (err) {
            console.error('Profile fetch exception:', err);
        }
    };

    const signOut = async () => {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
    };

    return (
        <AuthContext.Provider value={{ user, profile, loading, signOut }}>
            {!supabase && !loading ? (
                <div className="mx-auto max-w-[640px] px-6 py-20">
                    <h1 className="text-page">Site ayarları eksik</h1>
                    <p className="mt-4">
                        Veritabanı bağlantısı kurulamadı. Vercel panelindeki Environment Variables sayfasında şu iki değerin tanımlı olduğunu kontrol edin:
                    </p>
                    <ul className="mt-4 list-disc pl-6 text-ink">
                        <li>NEXT_PUBLIC_SUPABASE_URL</li>
                        <li>NEXT_PUBLIC_SUPABASE_ANON_KEY</li>
                    </ul>
                </div>
            ) : children}
        </AuthContext.Provider>
    );
}
