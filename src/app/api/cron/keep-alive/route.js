import { NextResponse } from 'next/server';
import { fail, serverError } from '@/lib/apiAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Supabase ücretsiz planda 7 gün az kullanılan projeyi duraklatıyor. vercel.json'daki
// görevler günün farklı saatlerinde burayı çağırır; yalnız okur, yanıtta veri dönmez.
const TABLES = ['users', 'classes', 'topics', 'assignments', 'submissions'];

export async function GET(request) {
    // Botları elemek için; adres gizli bilgi vermediğinden ayrı bir anahtar gerekmiyor.
    if (!request.headers.get('user-agent')?.startsWith('vercel-cron/')) return fail('Bulunamadı.', 404);
    if (!supabaseAdmin) return fail('Supabase yapılandırılmamış.', 500);

    try {
        for (const table of TABLES) {
            const { error } = await supabaseAdmin.from(table).select('id').limit(1);
            if (error) throw error;
        }
        return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (err) {
        return serverError('cron/keep-alive', err);
    }
}
