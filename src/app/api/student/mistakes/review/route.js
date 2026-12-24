import { NextResponse } from 'next/server';
import { requireRole, serverError } from '@/lib/apiAuth';
import { fetchAll, toClient, todayIstanbul } from '@/lib/mistakesServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Bugün sorulacaklar. Etiketler ve doğru cevap bilerek gönderilmez, yalnız cevabın olup olmadığı söylenir.
export async function GET(request) {
    try {
        const { profile, denied } = await requireRole(request, 'student');
        if (denied) return denied;

        const today = todayIstanbul();
        const rows = await fetchAll(() => supabaseAdmin.from('mistake_questions').select('*')
            .eq('student_id', profile.id).lte('next_review', today).order('next_review').order('id'));
        const questions = await Promise.all(rows.map(async (row) => {
            const { id, option_count, photo } = await toClient(row, today);
            return { id, option_count, photo, has_answer: !!row.correct_answer };
        }));
        return NextResponse.json({ questions });
    } catch (err) {
        return serverError('student/mistakes/review', err);
    }
}
