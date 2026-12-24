import { NextResponse } from 'next/server';
import { fail, findManagedStudent, requireRole, serverError } from '@/lib/apiAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Yönetici öğretmen ve öğrenci hesaplarını, öğretmen yalnız kendi öğrencisini silebilir.
async function canDelete(profile, userId) {
    if (profile.role === 'teacher') return !!(await findManagedStudent(profile, userId));

    const { data, error } = await supabaseAdmin.from('users').select('role').eq('id', userId).maybeSingle();
    if (error) throw error;
    return !!data && data.role !== 'admin';
}

export async function DELETE(request) {
    try {
        const { profile, denied } = await requireRole(request, 'admin', 'teacher');
        if (denied) return denied;

        const { userId } = await request.json();
        if (typeof userId !== 'string' || !userId) return fail('Kullanıcı seçilmedi.');
        if (!(await canDelete(profile, userId))) return fail('Kullanıcı bulunamadı ya da silme yetkiniz yok.', 404);

        // Bağlı kayıtlar CASCADE ile silinir
        const { error: dbError } = await supabaseAdmin.from('users').delete().eq('id', userId);
        if (dbError) throw dbError;

        const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
        if (authError) throw authError;

        return NextResponse.json({ success: true });
    } catch (err) {
        return serverError('admin/delete-user', err);
    }
}
