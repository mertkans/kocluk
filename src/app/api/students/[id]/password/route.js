import { NextResponse } from 'next/server';
import { fail, findManagedStudent, generatePassword, requireRole, serverError } from '@/lib/apiAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Öğrenciye yeni şifre verir. Mevcut şifre okunamaz, çünkü saklanmaz.
export async function POST(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'teacher', 'admin');
        if (denied) return denied;

        const { id } = await params;
        if (!(await findManagedStudent(profile, id))) return fail('Öğrenci bulunamadı.', 404);

        const password = generatePassword();
        const { error } = await supabaseAdmin.auth.admin.updateUserById(id, {
            password,
            user_metadata: { plain_password: null }, // eski kayıtlardaki açık şifreyi siler
        });
        if (error) throw error;

        return NextResponse.json({ success: true, password }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (err) {
        return serverError('students/password', err);
    }
}
