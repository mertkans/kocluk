import { NextResponse } from 'next/server';
import { requireRole, serverError } from '@/lib/apiAuth';
import { toStudentView } from '@/lib/studentAssignments';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(request) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;

        const [assigned, submitted] = await Promise.all([
            supabaseAdmin.from('assignment_students').select('assignment_id, assignments(*)').eq('student_id', profile.id),
            supabaseAdmin.from('submissions').select('assignment_id, score').eq('student_id', profile.id),
        ]);
        if (assigned.error) throw assigned.error;
        if (submitted.error) throw submitted.error;

        return NextResponse.json({
            assignments: assigned.data.filter((row) => row.assignments).map((row) => toStudentView(row.assignments)),
            submissions: submitted.data,
        });
    } catch (err) {
        return serverError('student/assignments', err);
    }
}
