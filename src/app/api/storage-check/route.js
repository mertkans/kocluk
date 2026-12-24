import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/apiAuth';
import { deletePhoto, putPhoto, signedPhotoUrl, storageReady } from '@/lib/r2';

// Geçici: depolama ayarlarının canlıda çalıştığını doğrular.
export async function GET(request) {
    const { denied } = await requireRole(request, 'teacher');
    if (denied) return denied;
    if (!storageReady) return NextResponse.json({ ok: false, step: 'ayar eksik' });
    const key = `deneme/${crypto.randomUUID()}.txt`;
    try {
        await putPhoto(key, new TextEncoder().encode('deneme'), 'text/plain');
        const read = await fetch(await signedPhotoUrl(key, 60));
        await deletePhoto(key);
        return NextResponse.json({ ok: read.ok });
    } catch (err) {
        return NextResponse.json({ ok: false, step: String(err.message).slice(0, 60) });
    }
}
