import { NextResponse } from 'next/server';
import { fail, requireRole, serverError } from '@/lib/apiAuth';
import { evaluateMultiTestSubmission, evaluateSubmission, getAssignmentTests } from '@/lib/evaluate';
import { cleanAnswers, toStudentView } from '@/lib/studentAssignments';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

async function load(profile, id) {
    const [assigned, submitted] = await Promise.all([
        supabaseAdmin.from('assignment_students').select('assignment_id, assignments(*)').eq('assignment_id', id).eq('student_id', profile.id).maybeSingle(),
        supabaseAdmin.from('submissions').select('*').eq('assignment_id', id).eq('student_id', profile.id).maybeSingle(),
    ]);
    if (assigned.error) throw assigned.error;
    if (submitted.error) throw submitted.error;
    return { assignment: assigned.data?.assignments, submission: submitted.data };
}

export async function GET(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;

        const { assignment, submission } = await load(profile, (await params).id);
        if (!assignment) return fail('Ödev bulunamadı.', 404);

        return NextResponse.json({ assignment: toStudentView(assignment, !!submission), submission });
    } catch (err) {
        return serverError('student/assignment', err);
    }
}

// Puan burada hesaplanır; öğrencinin tarayıcısından gelen puana güvenilmez.
export async function POST(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;

        const { id } = await params;
        const { assignment, submission } = await load(profile, id);
        if (!assignment) return fail('Ödev bulunamadı.', 404);
        if (submission) return fail('Bu ödevi daha önce teslim ettiniz.', 409);

        const tests = getAssignmentTests(assignment);
        const answers = cleanAnswers((await request.json()).answers, tests);
        if (!Object.values(answers).some((a) => Object.keys(a).length > 0)) return fail('En az bir soruyu cevaplamalısınız.');

        // Eski biçimli ödevlerde (tests alanı boş) cevaplar düz nesne olarak saklanır
        const isMultiTest = Array.isArray(assignment.tests) && assignment.tests.length > 0;
        const row = { assignment_id: id, student_id: profile.id };
        if (isMultiTest) {
            const { overall, perTest } = evaluateMultiTestSubmission(answers, tests);
            row.answers = answers;
            row.score = { ...overall, perTest: perTest.map((t) => ({ testId: t.testId, testName: t.testName, ...t.score })) };
        } else {
            row.answers = answers[tests[0].id];
            row.score = evaluateSubmission(row.answers, tests[0].answer_key).score;
        }

        const { data, error } = await supabaseAdmin.from('submissions').insert([row]).select().single();
        if (error?.code === '23505') return fail('Bu ödevi daha önce teslim ettiniz.', 409);
        if (error) throw error;

        return NextResponse.json({ assignment: toStudentView(assignment, true), submission: data });
    } catch (err) {
        return serverError('student/submit', err);
    }
}
