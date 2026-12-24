import 'server-only';
import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const MIN_PASSWORD_LENGTH = 8;

export function fail(message, status = 400) {
    return NextResponse.json({ error: message }, { status });
}

// Ayrıntı yalnız sunucu kaydına yazılır, kullanıcıya iç hata metni gösterilmez.
export function serverError(where, err) {
    console.error(`[${where}]`, err);
    return fail('Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.', 500);
}

/**
 * supabaseAdmin veritabanı kurallarını (RLS) atlar; onu kullanan her adres önce
 * bu denetimden geçmelidir. Rol, istekten değil veritabanından okunur.
 * @returns {Promise<{ profile?: { id: string, role: string }, denied?: Response }>}
 */
export async function requireRole(request, ...roles) {
    if (!supabaseAdmin) return { denied: fail('Supabase yapılandırılmamış.', 500) };

    const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) return { denied: fail('Bu işlem için giriş yapmalısınız.', 401) };

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return { denied: fail('Oturumunuz sona ermiş. Lütfen yeniden giriş yapın.', 401) };

    const { data: profile, error: profileError } = await supabaseAdmin
        .from('users')
        .select('id, role')
        .eq('id', data.user.id)
        .maybeSingle();
    if (profileError) return { denied: serverError('requireRole', profileError) };
    if (!profile || !roles.includes(profile.role)) return { denied: fail('Bu işlem için yetkiniz yok.', 403) };

    return { profile };
}

// Öğretmen yalnız kendi öğrencisine, yönetici bütün öğrencilere erişir.
export async function findManagedStudent(profile, studentId) {
    let query = supabaseAdmin.from('users').select('id, created_by').eq('id', studentId).eq('role', 'student');
    if (profile.role !== 'admin') query = query.eq('created_by', profile.id);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    return data;
}

export async function ownsClass(teacherId, classId) {
    const { data, error } = await supabaseAdmin
        .from('classes')
        .select('id')
        .eq('id', classId)
        .eq('teacher_id', teacherId)
        .maybeSingle();
    if (error) throw error;
    return !!data;
}

// Boş değer null olur; sayı değilse ya da eksiyse undefined döner.
export function parsePrice(value) {
    if (value === undefined || value === null || value === '') return null;
    const price = Number(value);
    return Number.isFinite(price) && price >= 0 ? price : undefined;
}

export const text = (value) => (typeof value === 'string' ? value.trim() : '');

// Birbirine benzeyen 0/O, 1/l/I yok: şifre öğrenciye elle iletiliyor.
const PASSWORD_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

export function generatePassword(length = 10) {
    return Array.from({ length }, () => PASSWORD_CHARS[randomInt(PASSWORD_CHARS.length)]).join('');
}

/** Auth hesabı ile users satırını birlikte açar; ikincisi olmazsa ilkini geri alır. */
export async function createAccount({ email, password, profile }) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) {
        if (error.code === 'email_exists' || error.message?.includes('already been registered')) {
            return { denied: fail('Bu e-posta adresi zaten kayıtlı.') };
        }
        if (error.status >= 400 && error.status < 500) {
            console.error('[createAccount]', error);
            return { denied: fail('Hesap açılamadı. E-posta adresini ve şifreyi kontrol edin.') };
        }
        return { denied: serverError('createAccount', error) };
    }

    const id = data.user.id;
    const { error: profileError } = await supabaseAdmin.from('users').insert([{ ...profile, id, email }]);
    if (profileError) {
        await supabaseAdmin.auth.admin.deleteUser(id);
        return { denied: serverError('createAccount', profileError) };
    }
    return { id };
}
