import { NextResponse } from 'next/server';
import { createAccount, fail, MIN_PASSWORD_LENGTH, requireRole, serverError, text } from '@/lib/apiAuth';

export async function POST(request) {
    try {
        const { denied } = await requireRole(request, 'admin');
        if (denied) return denied;

        const body = await request.json();
        const name = text(body.name);
        const email = text(body.email).toLowerCase();
        const password = body.password;

        if (!name || !email || typeof password !== 'string') return fail('Ad, e-posta ve şifre zorunludur.');
        if (password.length < MIN_PASSWORD_LENGTH) return fail(`Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`);

        const account = await createAccount({ email, password, profile: { name, role: 'teacher' } });
        if (account.denied) return account.denied;

        return NextResponse.json({ success: true, teacher: { id: account.id, name, email } });
    } catch (err) {
        return serverError('admin/create-teacher', err);
    }
}
