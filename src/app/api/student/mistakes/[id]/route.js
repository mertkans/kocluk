import { NextResponse } from 'next/server';
import { fail, requireRole, serverError } from '@/lib/apiAuth';
import { findOwnQuestion, readTags, toClient, todayIstanbul } from '@/lib/mistakesServer';
import { deletePhoto } from '@/lib/r2';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function PATCH(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;
        const question = await findOwnQuestion(profile.id, (await params).id);
        if (!question) return fail('Soru bulunamadı.', 404);

        const { tags, error: tagError } = readTags(await request.json(), question.option_count);
        if (tagError) return fail(tagError);
        if (!Object.keys(tags).length) return fail('Değişiklik gönderilmedi.');

        const { data, error } = await supabaseAdmin.from('mistake_questions').update(tags).eq('id', question.id).select().single();
        if (error) throw error;
        return NextResponse.json({ question: await toClient(data, todayIstanbul()) });
    } catch (err) {
        return serverError('student/mistake', err);
    }
}

export async function DELETE(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;
        const question = await findOwnQuestion(profile.id, (await params).id);
        if (!question) return fail('Soru bulunamadı.', 404);

        // Önce fotoğraf: orada hata olursa satır durur ve silme yeniden denenebilir
        if (question.photo_key) await deletePhoto(question.photo_key);
        const { error } = await supabaseAdmin.from('mistake_questions').delete().eq('id', question.id);
        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (err) {
        return serverError('student/mistake', err);
    }
}
