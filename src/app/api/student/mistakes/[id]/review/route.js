import { NextResponse } from 'next/server';
import { fail, requireRole, serverError } from '@/lib/apiAuth';
import { applyReview, isDue } from '@/lib/mistakes';
import { findOwnQuestion, toClient, todayIstanbul } from '@/lib/mistakesServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// { choice: 'B' } ya da { solved: true | false }. Doğru cevap girilmişse sonuca sunucu karar verir.
export async function POST(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;
        const question = await findOwnQuestion(profile.id, (await params).id);
        if (!question) return fail('Soru bulunamadı.', 404);

        const today = todayIstanbul();
        if (!isDue(question, today)) return fail('Bu sorunun tekrarı bugün için yapılmış.', 409);

        const { choice, solved } = await request.json();
        let correct = false;
        if (solved !== false) {
            if (question.correct_answer) {
                if (!['A', 'B', 'C', 'D', 'E'].slice(0, question.option_count).includes(choice)) return fail('Bir şık seçin.');
                correct = choice === question.correct_answer;
            } else {
                if (solved !== true) return fail('Soruyu çözüp çözemediğinizi seçin.');
                correct = true;
            }
        }

        // Aynı tekrar iki kez gönderilirse (çift dokunma) ikincisi hiçbir satırı değiştirmez
        const { data, error } = await supabaseAdmin.from('mistake_questions').update(applyReview(question, correct, today))
            .eq('id', question.id).eq('review_count', question.review_count).select().maybeSingle();
        if (error) throw error;
        if (!data) return fail('Bu sorunun tekrarı bugün için yapılmış.', 409);
        return NextResponse.json({ correct, question: await toClient(data, today) });
    } catch (err) {
        return serverError('student/mistake/review', err);
    }
}
