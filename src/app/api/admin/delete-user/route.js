import { NextResponse } from 'next/server';
import { fail, findManagedStudent, requireRole, serverError } from '@/lib/apiAuth';
import { fetchAll } from '@/lib/mistakesServer';
import { deletePhoto } from '@/lib/r2';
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

        const photos = await fetchAll(() => supabaseAdmin.from('mistake_questions').select('id, photo_key')
            .eq('student_id', userId).not('photo_key', 'is', null).order('id'));

        // Bağlı kayıtlar CASCADE ile silinir
        const { error: dbError } = await supabaseAdmin.from('users').delete().eq('id', userId);
        if (dbError) throw dbError;

        const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
        if (authError) throw authError;

        // Hata defteri fotoğrafları veritabanında olmadığı için ayrıca silinir
        for (let i = 0; i < photos.length; i += 10) {
            await Promise.all(photos.slice(i, i + 10).map((q) => deletePhoto(q.photo_key).catch((err) => console.error('[delete-user/photo]', q.photo_key, err))));
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        return serverError('admin/delete-user', err);
    }
}
