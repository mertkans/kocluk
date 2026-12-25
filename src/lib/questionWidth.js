// Sorunun kitapta tek sütun mu, sayfa genişliğinde mi basıldığını yazının boyundan anlar:
// fotoğrafın eni yazı yüksekliğinin kaç katıysa soru o kadar geniştir.
// Kırpılan fotoğrafın çözünürlüğü ve oranı bunu söylemez.

// Denemelerde tek sütunluk sorularda 26-45, sayfa genişliğindekilerde 52-100 çıktı.
const WIDE_RATIO = 48;
const STRIPS = 24;

/** Fotoğraf eninin ortanca yazı yüksekliğine oranı; yeterli yazı yoksa 0. rgba: canvas verisi */
export function widthToTextRatio(rgba, width, height) {
    const gray = new Uint8Array(width * height);
    // sum: sol üstten o noktaya kadarki parlaklık toplamı; çevrenin ortalaması buradan bulunur
    const sum = new Float64Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
        let row = 0;
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            gray[i] = rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11;
            row += gray[i];
            sum[(y + 1) * (width + 1) + x + 1] = sum[y * (width + 1) + x + 1] + row;
        }
    }
    const radius = Math.max(8, Math.round(width / 30));
    // Gölgeli fotoğrafta da çalışsın diye her nokta kendi çevresiyle karşılaştırılır
    const isInk = (x, y) => {
        const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1);
        const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1);
        const total = sum[y1 * (width + 1) + x1] - sum[y0 * (width + 1) + x1] - sum[y1 * (width + 1) + x0] + sum[y0 * (width + 1) + x0];
        return gray[y * width + x] < (total / ((x1 - x0) * (y1 - y0))) * 0.8;
    };

    // Dar dikey şeritlerde bakılır: eğik çekilmiş satırlar birbirine karışmaz
    const strip = width / STRIPS;
    const heights = [];
    for (let s = 0; s < STRIPS; s++) {
        const from = Math.floor(s * strip), to = Math.floor((s + 1) * strip);
        let run = 0;
        for (let y = 0; y <= height; y++) {
            let ink = 0;
            if (y < height) for (let x = from; x < to; x++) if (isInk(x, y)) ink++;
            if (ink > strip * 0.05) run++;
            else {
                // Lekeler ve şekiller yazı sayılmaz
                if (run > width / 160 && run < width / 12) heights.push(run);
                run = 0;
            }
        }
    }
    if (heights.length < 12) return 0;
    heights.sort((a, b) => a - b);
    return width / heights[heights.length >> 1];
}

export function looksWide(canvas) {
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
    return widthToTextRatio(data, width, height) > WIDE_RATIO;
}
