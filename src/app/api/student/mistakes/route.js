import { randomUUID } from 'node:crypto';
import { after, NextResponse } from 'next/server';
import { fail, requireRole, serverError } from '@/lib/apiAuth';
import { addDaysIso, MAX_ACTIVE, MAX_PHOTO_BYTES, mistakeOptionCount, REVIEW_GAPS } from '@/lib/mistakes';
import { cleanLearnedPhotos, loadQuestions, readTags, toClient, todayIstanbul } from '@/lib/mistakesServer';
import { deletePhoto, putPhoto, storageReady } from '@/lib/r2';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Cloudflare R2'nin ücretsiz alanı 10 GB; ücret çıkmasın diye 9 GB'ta yükleme durur.
const STORAGE_LIMIT = 9 * 1000 ** 3;

export async function GET(request) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;

        const today = todayIstanbul();
        const questions = await loadQuestions(profile.id);
        after(cleanLearnedPhotos);
        return NextResponse.json({ today, questions: await Promise.all(questions.map((q) => toClient(q, today))) });
    } catch (err) {
        return serverError('student/mistakes', err);
    }
}

// Tür, dosya adına ya da tarayıcının bildirdiğine göre değil içeriğe göre anlaşılır.
function photoType(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
    const ascii = (from, to) => String.fromCharCode(...bytes.subarray(from, to));
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
    return null;
}

export async function POST(request) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;
        if (!storageReady) return fail('Fotoğraf saklama henüz ayarlanmamış.', 503);
        if (Number(request.headers.get('content-length')) > MAX_PHOTO_BYTES + 20000) return fail('Fotoğraf çok büyük.', 413);

        const form = await request.formData();
        const photo = form.get('photo');
        if (!(photo instanceof File) || !photo.size) return fail('Sorunun fotoğrafını ekleyin.');
        if (photo.size > MAX_PHOTO_BYTES) return fail('Fotoğraf çok büyük.', 413);
        const bytes = new Uint8Array(await photo.arrayBuffer());
        const kind = photoType(bytes);
        if (!kind) return fail('Fotoğraf JPG ya da WEBP olmalı.');

        const [student, active, used] = await Promise.all([
            supabaseAdmin.from('users').select('class_level').eq('id', profile.id).single(),
            supabaseAdmin.from('mistake_questions').select('id', { count: 'exact', head: true }).eq('student_id', profile.id).is('learned_at', null),
            supabaseAdmin.rpc('mistake_photo_bytes'),
        ]);
        for (const result of [student, active, used]) if (result.error) throw result.error;

        const optionCount = mistakeOptionCount(student.data.class_level);
        const { tags, error: tagError } = readTags({
            subject: form.get('subject'),
            error_type: form.get('error_type'),
            topic: form.get('topic'),
            source: form.get('source'),
            correct_answer: form.get('correct_answer'),
        }, optionCount);
        if (tagError) return fail(tagError);
        if (active.count >= MAX_ACTIVE) return fail(`Defterinizde öğrenilmeyi bekleyen ${MAX_ACTIVE} soru var. Yeni soru eklemek için önce bunların bir kısmını öğrenin ya da silin.`, 409);
        if (Number(used.data) + bytes.length > STORAGE_LIMIT) return fail('Fotoğraf alanı doldu, şimdilik yeni soru eklenemiyor. Lütfen öğretmeninize haber verin.', 507);

        const id = randomUUID();
        const photoKey = `${profile.id}/${id}.${kind.ext}`;
        await putPhoto(photoKey, bytes, kind.type);

        const today = todayIstanbul();
        const { data, error } = await supabaseAdmin.from('mistake_questions').insert([{
            ...tags,
            id,
            student_id: profile.id,
            option_count: optionCount,
            photo_key: photoKey,
            photo_bytes: bytes.length,
            next_review: addDaysIso(today, REVIEW_GAPS[0]),
        }]).select().single();
        if (error) {
            await deletePhoto(photoKey).catch((err) => console.error('[mistakes/rollback]', err));
            throw error;
        }
        return NextResponse.json({ question: await toClient(data, today) });
    } catch (err) {
        return serverError('student/mistakes', err);
    }
}
