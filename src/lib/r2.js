import 'server-only';
import { AwsClient } from 'aws4fetch';

// Hata defteri fotoğrafları Cloudflare R2'de durur. Bucket herkese kapalıdır;
// fotoğraf yalnız süreli, imzalı bir bağlantıyla görüntülenir.
const accountId = process.env.R2_ACCOUNT_ID?.trim();
const bucket = process.env.R2_BUCKET?.trim();
const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

export const storageReady = Boolean(accountId && bucket && accessKeyId && secretAccessKey);

// R2_ENDPOINT yalnız yerel denemeler için
const base = `${process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`}/${bucket}`;
const client = storageReady ? new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' }) : null;

const urlFor = (key) => `${base}/${key.split('/').map(encodeURIComponent).join('/')}`;

export async function putPhoto(key, bytes, contentType) {
    const res = await client.fetch(urlFor(key), {
        method: 'PUT',
        body: bytes,
        headers: { 'Content-Type': contentType, 'Cache-Control': 'private, max-age=3600' },
    });
    if (!res.ok) throw new Error(`R2 yükleme: ${res.status}`);
}

/** Fotoğrafın içeriği; dosya yoksa null. */
export async function getPhoto(key) {
    const res = await client.fetch(urlFor(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2 okuma: ${res.status}`);
    return res;
}

export async function deletePhoto(key) {
    const res = await client.fetch(urlFor(key), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw new Error(`R2 silme: ${res.status}`);
}

// İmza saati saat başına yuvarlanır: aynı saat içinde aynı bağlantı çıkar, tarayıcı fotoğrafı yeniden indirmez.
export async function signedPhotoUrl(key) {
    const datetime = `${new Date().toISOString().slice(0, 13).replace(/-/g, '')}0000Z`;
    const signed = await client.sign(`${urlFor(key)}?X-Amz-Expires=7200`, { aws: { signQuery: true, datetime } });
    return signed.url;
}
