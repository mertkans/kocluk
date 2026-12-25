import { fail, findManagedStudent, requireRole, serverError } from '@/lib/apiAuth';
import { findOwnQuestion, photoResponse } from '@/lib/mistakesServer';

// [id]: öğrencinin kimliği. PDF için fotoğrafın kendisi.
export async function GET(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'teacher');
        if (denied) return denied;
        const { id, questionId } = await params;
        const student = await findManagedStudent(profile, id);
        const question = student && await findOwnQuestion(student.id, questionId);
        if (!question) return fail('Soru bulunamadı.', 404);
        return await photoResponse(question);
    } catch (err) {
        return serverError('teacher/mistake/photo', err);
    }
}
