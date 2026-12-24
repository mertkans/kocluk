import { NextResponse } from 'next/server';
import { createAccount, fail, generatePassword, ownsClass, parsePrice, requireRole, serverError, text } from '@/lib/apiAuth';
import { parseGrade } from '@/lib/gradeLevel';

export async function POST(request) {
    try {
        const { profile, denied } = await requireRole(request, 'teacher');
        if (denied) return denied;

        const body = await request.json();
        const name = text(body.name);
        const email = text(body.email).toLowerCase();
        const price = parsePrice(body.defaultLessonPrice);
        const grade = parseGrade(body.gradeLevel);

        if (!name || !email) return fail('Ad ve e-posta zorunludur.');
        if (!grade) return fail('Sınıf seviyesini seçin.');
        if (price === undefined) return fail('Ders ücreti geçerli bir sayı olmalıdır.');
        if (body.classId && !(await ownsClass(profile.id, body.classId))) return fail('Seçilen sınıf bulunamadı.');

        const password = generatePassword();
        const account = await createAccount({
            email,
            password,
            profile: {
                name,
                phone: text(body.phone) || null,
                class_id: body.classId || null,
                class_level: grade,
                role: 'student',
                created_by: profile.id,
                default_lesson_price: price,
            },
        });
        if (account.denied) return account.denied;

        // Şifre hiçbir yerde saklanmaz, yalnız bu yanıtta bir kez gösterilir.
        return NextResponse.json(
            { success: true, student: { id: account.id, name, email, password } },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (err) {
        return serverError('students/create', err);
    }
}
