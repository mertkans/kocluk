// Fotoğrafı telefonda hazırlar: sunucuya yalnız kırpılmış ve küçültülmüş hâli gider.
// Tuvalden yeniden kaydedildiği için konum gibi gizli bilgiler de silinmiş olur.

// Kırpma, telefonun çektiği boyutta yapılır (12 megapiksel); soru küçültülmüş sayfadan kesilmez.
// Belleği az telefonda ve daha büyük fotoğrafta sayfa bu sınıra iner.
const MAX_PIXELS = 12.5e6;
const MAX_PIXELS_LOW_MEMORY = 5e6;
const SIDES = [1400, 1100, 900]; // Kaydedilen fotoğrafın uzun kenarı
const TARGET_BYTES = 200 * 1024;

function newCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
}

async function decode(file) {
    try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            return img;
        } finally {
            URL.revokeObjectURL(url);
        }
    }
}

export async function fileToCanvas(file) {
    const image = await decode(file);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const limit = navigator.deviceMemory <= 2 ? MAX_PIXELS_LOW_MEMORY : MAX_PIXELS;
    const scale = Math.min(1, Math.sqrt(limit / (width * height)));
    const canvas = newCanvas(width * scale, height * scale);
    const ctx = canvas.getContext('2d');
    // Saydam ekran görüntülerinin arkası siyah çıkmasın
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close?.();
    return canvas;
}

export function rotateCanvas(source) {
    const canvas = newCanvas(source.height, source.width);
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(source, 0, 0);
    return canvas;
}

/** Seçili alanı keser, uzun kenarı kayıt boyutundan büyükse küçültür. rect: 0–1 arası { x, y, w, h } */
export function cropCanvas(source, rect) {
    const width = Math.max(1, Math.round(source.width * rect.w));
    const height = Math.max(1, Math.round(source.height * rect.h));
    const scale = Math.min(1, SIDES[0] / Math.max(width, height));
    const canvas = newCanvas(width * scale, height * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, Math.round(source.width * rect.x), Math.round(source.height * rect.y), width, height, 0, 0, canvas.width, canvas.height);
    return canvas;
}

/** Büyük tuvalin belleğini hemen bırakır; iPhone art arda eklenen fotoğraflarda sınıra takılmasın. */
export function releaseCanvas(canvas) {
    canvas.width = canvas.height = 0;
}

export function drawStrokes(ctx, strokes) {
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const { width, points } of strokes) {
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        // Tek dokunuş da bir nokta bıraksın
        if (points.length === 1) ctx.lineTo(points[0][0] + 0.1, points[0][1]);
        for (const point of points.slice(1)) ctx.lineTo(...point);
        ctx.stroke();
    }
}

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/** Yazı okunur kalacak biçimde, 200 KB'ın altına inene kadar önce kaliteyi sonra boyutu düşürür. */
export async function compress(source) {
    let type = 'image/webp';
    let best = null;
    for (const side of SIDES) {
        const scale = Math.min(1, side / Math.max(source.width, source.height));
        const canvas = newCanvas(source.width * scale, source.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.8, 0.65, 0.5]) {
            let blob = await toBlob(canvas, type, quality);
            // Safari WebP yazamaz, sessizce PNG verir
            if (blob?.type !== type) {
                type = 'image/jpeg';
                blob = await toBlob(canvas, type, quality);
            }
            if (!blob) throw new Error('Fotoğraf hazırlanamadı.');
            if (!best || blob.size < best.size) best = blob;
            if (blob.size <= TARGET_BYTES) return blob;
        }
    }
    return best;
}
