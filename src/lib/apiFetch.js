import { supabase } from '@/lib/supabaseClient';

/** Kendi sunucu adreslerimize, oturum anahtarını ekleyerek istek gönderir. */
export async function apiFetch(path, options = {}) {
    const { data } = await supabase.auth.getSession();
    const headers = new Headers(options.headers);
    if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
    return fetch(path, { ...options, headers });
}
