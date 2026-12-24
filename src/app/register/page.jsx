'use client';

import { useState } from 'react';
import AuthLayout from '@/components/AuthLayout';
import { Button, Field, LinkButton, Notice } from '@/components/ui';
import { supabase } from '@/lib/supabaseClient';

export default function RegisterPage() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleRegister = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            // 1. Sunucu tarafında kayıt (Admin API — RLS bypass)
            const res = await fetch('/api/teachers/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password }),
            });
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.error);
            }

            // 2. Otomatik giriş yap
            const { error: loginError } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (loginError) throw loginError;

            window.location.href = '/teacher';
        } catch (err) {
            if (err.message?.includes('already')) {
                setError('Bu e-posta adresi zaten kayıtlı.');
            } else {
                setError(err.message);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthLayout title="Öğretmen kaydı">
            <form onSubmit={handleRegister} className="space-y-5">
                {error && <Notice>{error}</Notice>}
                <Field label="Ad soyad">
                    <input type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field" />
                </Field>
                <Field label="E-posta adresi">
                    <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
                </Field>
                <Field label="Şifre" hint="En az 8 karakter">
                    <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
                </Field>
                <Button type="submit" disabled={loading} className="w-full">
                    {loading ? 'Kaydediliyor…' : 'Kayıt ol'}
                </Button>
            </form>
            <p className="mt-8">
                Zaten hesabınız var mı? <LinkButton href="/login">Giriş yapın</LinkButton>
            </p>
        </AuthLayout>
    );
}
