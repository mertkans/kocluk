import { after, NextResponse } from 'next/server';
import { fail, findManagedStudent, requireRole, serverError } from '@/lib/apiAuth';
import { cleanLearnedPhotos, findOwnQuestion, loadQuestions, toClient, todayIstanbul } from '@/lib/mistakesServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// [id]: öğrencinin kimliği. Defteri yalnız öğrencinin kendisi ve öğretmeni görür.
export async function GET(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'teacher');
        if (denied) return denied;
        const student = await findManagedStudent(profile, (await params).id);
        if (!student) return fail('Öğrenci bulunamadı.', 404);

        const today = todayIstanbul();
        const [questions, { data: info, error }] = await Promise.all([
            loadQuestions(student.id),
            supabaseAdmin.from('users').select('name, class_level').eq('id', student.id).single(),
        ]);
        if (error) throw error;
        after(cleanLearnedPhotos);
        return NextResponse.json({ student: { id: student.id, ...info }, today, questions: await Promise.all(questions.map((q) => toClient(q, today))) });
    } catch (err) {
        return serverError('teacher/mistakes/student', err);
    }
}

// Öğretmen yalnız "derste çözelim" işaretini değiştirebilir.
export async function PATCH(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'teacher');
        if (denied) return denied;
        const student = await findManagedStudent(profile, (await params).id);
        if (!student) return fail('Öğrenci bulunamadı.', 404);

        const { questionId, for_lesson: forLesson } = await request.json();
        const question = await findOwnQuestion(student.id, String(questionId));
        if (!question || typeof forLesson !== 'boolean') return fail('Soru bulunamadı.', 404);

        const { data, error } = await supabaseAdmin.from('mistake_questions').update({ for_lesson: forLesson }).eq('id', question.id).select().single();
        if (error) throw error;
        return NextResponse.json({ question: await toClient(data, todayIstanbul()) });
    } catch (err) {
        return serverError('teacher/mistakes/student', err);
    }
}
