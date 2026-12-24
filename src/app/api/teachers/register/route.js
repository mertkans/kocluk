import { NextResponse } from 'next/server';
import { createAccount, fail, MIN_PASSWORD_LENGTH, serverError, text } from '@/lib/apiAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const MAX_TEACHERS_PER_HOUR = 15;

// Bu adres bilerek girişsiz çalışır: öğretmenler kendileri kaydolur.
export async function POST(request) {
    try {
        if (!supabaseAdmin) return fail('Supabase yapılandırılmamış.', 500);

        const body = await request.json();
        const name = text(body.name);
        const email = text(body.email).toLowerCase();
        const password = body.password;

        if (!name || !email || typeof password !== 'string') return fail('Ad, e-posta ve şifre zorunludur.');
        if (password.length < MIN_PASSWORD_LENGTH) return fail(`Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`);

        // Otomatik toplu hesap açılmasını önler
        const { count, error } = await supabaseAdmin
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('role', 'teacher')
            .gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString());
        if (error) throw error;
        if (count >= MAX_TEACHERS_PER_HOUR) return fail('Şu anda çok fazla kayıt isteği var. Lütfen bir saat sonra tekrar deneyin.', 429);

        const account = await createAccount({ email, password, profile: { name, role: 'teacher' } });
        if (account.denied) return account.denied;

        return NextResponse.json({ success: true, teacher: { id: account.id, name, email } });
    } catch (err) {
        return serverError('teachers/register', err);
    }
}
