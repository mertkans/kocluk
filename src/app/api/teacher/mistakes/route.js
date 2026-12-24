import { NextResponse } from 'next/server';
import { requireRole, serverError } from '@/lib/apiAuth';
import { addDaysIso, isDue } from '@/lib/mistakes';
import { fetchAll, todayIstanbul } from '@/lib/mistakesServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Öğretmenin öğrencileri ve her birinin defter özeti
export async function GET(request) {
    try {
        const { profile, denied } = await requireRole(request, 'teacher');
        if (denied) return denied;

        const today = todayIstanbul();
        const [students, questions] = await Promise.all([
            fetchAll(() => supabaseAdmin.from('users').select('id, name, class_level').eq('role', 'student').eq('created_by', profile.id).order('name').order('id')),
            fetchAll(() => supabaseAdmin.from('mistake_questions')
                .select('id, student_id, next_review, learned_at, last_reviewed_at, for_lesson, users!inner(created_by)')
                .eq('users.created_by', profile.id).order('id')),
        ]);

        const byStudent = Map.groupBy(questions, (q) => q.student_id);
        // Bir haftadır bekleyen tekrar varsa öğrenci tekrarlarını aksatıyor demektir
        const lateBefore = addDaysIso(today, -7);
        return NextResponse.json({
            students: students.map((student) => {
                const own = byStudent.get(student.id) || [];
                const due = own.filter((q) => isDue(q, today));
                return {
                    ...student,
                    total: own.length,
                    learned: own.filter((q) => q.learned_at).length,
                    due: due.length,
                    late: due.filter((q) => q.next_review <= lateBefore).length,
                    for_lesson: own.filter((q) => q.for_lesson).length,
                    last_reviewed_at: own.reduce((last, q) => (q.last_reviewed_at > (last || '') ? q.last_reviewed_at : last), null),
                };
            }),
        });
    } catch (err) {
        return serverError('teacher/mistakes', err);
    }
}
