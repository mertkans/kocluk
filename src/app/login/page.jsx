'use client';

import { useState } from 'react';
import AuthLayout from '@/components/AuthLayout';
import { Button, Field, LinkButton, Notice } from '@/components/ui';
import { supabase } from '@/lib/supabaseClient';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            if (!supabase) {
                throw new Error('Supabase bağlantısı yapılandırılmamış. .env.local dosyasını kontrol edin.');
            }

            const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (authError) throw authError;

            // Kullanıcının rolünü çek
            const userId = authData.user.id;
            console.log('Auth başarılı, user id:', userId);

            const { data: userData, error: userError } = await supabase
                .from('users')
                .select('role')
                .eq('id', userId)
                .single();

            console.log('Users sorgusu:', { userData, userError });

            if (userError) {
                throw new Error(
                    `Profil bulunamadı. Auth UUID: ${userId} — Lütfen Supabase "users" tablosundaki "id" sütununda bu UUID'nin olduğundan emin olun. (Hata: ${userError.code})`
                );
            }

            // Rol bazlı yönlendirme
            const routes = {
                admin: '/admin',
                teacher: '/teacher',
                student: '/student',
            };
            window.location.href = routes[userData.role] || '/';
        } catch (err) {
            console.error('Login hatası:', err);
            setError(
                err.message === 'Invalid login credentials'
                    ? 'E-posta veya şifre hatalı.'
                    : err.message
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthLayout title="Giriş yap">
            <form onSubmit={handleLogin} className="space-y-5">
                {error && <Notice>{error}</Notice>}
                <Field label="E-posta adresi">
                    <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
                </Field>
                <Field label="Şifre">
                    <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
                </Field>
                <Button type="submit" disabled={loading} className="w-full">
                    {loading ? 'Giriş yapılıyor…' : 'Giriş yap'}
                </Button>
            </form>
            <p className="mt-8">
                Öğretmen misiniz? <LinkButton href="/register">Hesap oluşturun</LinkButton>
            </p>
        </AuthLayout>
    );
}
