import { fail, requireRole, serverError } from '@/lib/apiAuth';
import { findOwnQuestion, photoResponse } from '@/lib/mistakesServer';

// PDF için fotoğrafın kendisi: tarayıcı R2'deki dosyanın içeriğini doğrudan okuyamaz.
export async function GET(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;
        const question = await findOwnQuestion(profile.id, (await params).id);
        if (!question) return fail('Soru bulunamadı.', 404);
        return await photoResponse(question);
    } catch (err) {
        return serverError('student/mistake/photo', err);
    }
}
