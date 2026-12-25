import 'server-only';
import { fail, text } from '@/lib/apiAuth';
import { ALL_SUBJECTS, ERROR_TYPES, isDue, MAX_TAG_LENGTH, PHOTO_KEEP_DAYS } from '@/lib/mistakes';
import { deletePhoto, getPhoto, signedPhotoUrl, storageReady } from '@/lib/r2';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Sunucu UTC çalışır; tekrar günleri Türkiye saatine göre başlar.
export const todayIstanbul = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

const PAGE = 1000;

/** Supabase bir istekte en çok 1000 satır verir; hepsini sayfa sayfa toplar. */
export async function fetchAll(buildQuery) {
    const rows = [];
    for (;;) {
        const { data, error } = await buildQuery().range(rows.length, rows.length + PAGE - 1);
        if (error) throw error;
        rows.push(...data);
        if (data.length < PAGE) return rows;
    }
}

export async function loadQuestions(studentId) {
    return fetchAll(() => supabaseAdmin.from('mistake_questions').select('*').eq('student_id', studentId)
        .order('created_at', { ascending: false }).order('id'));
}

/** Tarayıcıya gönderilen hâli: fotoğraf adı yerine bir saatlik bağlantı. */
export async function toClient(q, today) {
    return {
        id: q.id,
        subject: q.subject,
        error_type: q.error_type,
        topic: q.topic,
        source: q.source,
        correct_answer: q.correct_answer,
        option_count: q.option_count,
        streak: q.streak,
        next_review: q.next_review,
        learned_at: q.learned_at,
        review_count: q.review_count,
        wrong_count: q.wrong_count,
        last_correct: q.last_correct,
        last_reviewed_at: q.last_reviewed_at,
        for_lesson: q.for_lesson,
        created_at: q.created_at,
        due: isDue(q, today),
        photo: q.photo_key && storageReady ? await signedPhotoUrl(q.photo_key) : null,
    };
}

/** Etiketleri denetler. Yalnız gönderilen alanlar döner; hata varsa { error }. */
export function readTags(body, optionCount) {
    const tags = {};
    if ('subject' in body) {
        if (!ALL_SUBJECTS.includes(body.subject)) return { error: 'Ders seçin.' };
        tags.subject = body.subject;
    }
    if ('error_type' in body) {
        if (!ERROR_TYPES.some((t) => t.value === body.error_type)) return { error: 'Hata türünü seçin.' };
        tags.error_type = body.error_type;
    }
    for (const field of ['topic', 'source']) {
        if (!(field in body)) continue;
        const value = text(body[field]).replace(/\s+/g, ' ');
        if (value.length > MAX_TAG_LENGTH) return { error: `Konu ve kaynak en fazla ${MAX_TAG_LENGTH} harf olabilir.` };
        tags[field] = value || null;
    }
    if ('correct_answer' in body) {
        const answer = body.correct_answer || null;
        if (answer && !['A', 'B', 'C', 'D', 'E'].slice(0, optionCount).includes(answer)) return { error: 'Doğru cevap geçersiz.' };
        tags.correct_answer = answer;
    }
    if ('for_lesson' in body) tags.for_lesson = body.for_lesson === true;
    return { tags };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findOwnQuestion(studentId, id) {
    if (!UUID.test(id)) return null;
    const { data, error } = await supabaseAdmin.from('mistake_questions').select('*').eq('id', id).eq('student_id', studentId).maybeSingle();
    if (error) throw error;
    return data;
}

/** Fotoğrafı kendi adresimizden verir. Yetki denetimi bunu çağıran adreste yapılır. */
export async function photoResponse(question) {
    const photo = question.photo_key && storageReady ? await getPhoto(question.photo_key) : null;
    if (!photo) return fail('Fotoğraf bulunamadı.', 404);
    return new Response(photo.body, {
        headers: {
            'Content-Type': question.photo_key.endsWith('.webp') ? 'image/webp' : 'image/jpeg',
            'Cache-Control': 'private, no-store',
        },
    });
}

/**
 * 30 gün önce öğrenilmiş soruların fotoğraflarını siler (defter açıldıkça, en çok 20 tane).
 * Önce R2'den silinir: orada hata olursa kayıt durur ve sonraki açılışta yeniden denenir.
 */
export async function cleanLearnedPhotos() {
    if (!storageReady) return;
    try {
        const before = new Date(Date.now() - PHOTO_KEEP_DAYS * 86400000).toISOString();
        const { data, error } = await supabaseAdmin.from('mistake_questions').select('id, photo_key')
            .not('photo_key', 'is', null).lte('learned_at', before).limit(20);
        if (error) throw error;
        for (const q of data) {
            await deletePhoto(q.photo_key);
            const { error: updateError } = await supabaseAdmin.from('mistake_questions').update({ photo_key: null, photo_bytes: 0 }).eq('id', q.id);
            if (updateError) throw updateError;
        }
    } catch (err) {
        console.error('[mistakes/clean]', err);
    }
}
