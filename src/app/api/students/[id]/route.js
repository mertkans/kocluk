import { NextResponse } from 'next/server';
import { fail, findManagedStudent, ownsClass, parsePrice, requireRole, serverError, text } from '@/lib/apiAuth';
import { parseGrade } from '@/lib/gradeLevel';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function PUT(request, { params }) {
    try {
        const { profile, denied } = await requireRole(request, 'teacher', 'admin');
        if (denied) return denied;

        const { id } = await params;
        const student = await findManagedStudent(profile, id);
        if (!student) return fail('Öğrenci bulunamadı.', 404);

        const { name, phone, classId, gradeLevel, email, defaultLessonPrice } = await request.json();
        if (!text(name)) return fail('Ad soyad zorunludur.');

        const updateData = { name: text(name), phone: text(phone) || null };

        if (defaultLessonPrice !== undefined) {
            const price = parsePrice(defaultLessonPrice);
            if (price === undefined) return fail('Ders ücreti geçerli bir sayı olmalıdır.');
            updateData.default_lesson_price = price;
        }

        if (gradeLevel !== undefined) {
            const grade = parseGrade(gradeLevel);
            if (!grade) return fail('Sınıf seviyesini seçin.');
            updateData.class_level = grade;
        }

        if (classId !== undefined) {
            if (classId && !(await ownsClass(student.created_by, classId))) return fail('Seçilen sınıf bulunamadı.');
            updateData.class_id = classId || null;
        }

        const { error: profileError } = await supabaseAdmin.from('users').update(updateData).eq('id', id);
        if (profileError) throw profileError;

        const newEmail = text(email).toLowerCase();
        if (newEmail) {
            const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, { email: newEmail });
            if (authError) {
                console.error('[students/update]', authError);
                return fail('Bilgiler kaydedildi ama e-posta değiştirilemedi. Adres başka bir hesapta kayıtlı olabilir.');
            }
            const { error: emailError } = await supabaseAdmin.from('users').update({ email: newEmail }).eq('id', id);
            if (emailError) throw emailError;
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        return serverError('students/update', err);
    }
}
