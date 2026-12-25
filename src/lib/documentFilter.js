// Belge filtresi: kağıdı beyazlatır, kumlanmayı temizler, yazıyı keskinleştirir.
// Kağıdın ışığı 2. derece yumuşak bir yüzeyle tahmin edilir. Yüzey taralı bir şekli
// takip edemediği için taralı alan "gölge" sanılıp silinmez.

const MIN_PAPER_SHARE = 0.55; // Kağıt bundan az yer kaplıyorsa (sert gölge, büyük resim) filtre uygulanmaz
const MIN_PAPER_LIGHT = 70; // Koyu zeminli ekran görüntüsünde kağıt yoktur
const SHARPEN = 1.6;

const luminance = (r, g, b) => r * 0.3 + g * 0.59 + b * 0.11;
const surfaceAt = (k, x, y) => k[0] + k[1] * x + k[2] * y + k[3] * x * x + k[4] * x * y + k[5] * y * y;

/** blocks içindeki kağıt bloklarına en küçük karelerle yüzey uydurur; çözülemezse null. */
function fitSurface(blocks, valueOf) {
    const rows = Array.from({ length: 6 }, () => new Float64Array(7));
    for (const block of blocks) {
        const { x, y } = block;
        const terms = [1, x, y, x * x, x * y, y * y];
        const value = valueOf(block);
        for (let i = 0; i < 6; i++) {
            for (let j = 0; j < 6; j++) rows[i][j] += terms[i] * terms[j];
            rows[i][6] += terms[i] * value;
        }
    }
    for (let i = 0; i < 6; i++) {
        let pivot = i;
        for (let r = i + 1; r < 6; r++) if (Math.abs(rows[r][i]) > Math.abs(rows[pivot][i])) pivot = r;
        [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
        if (Math.abs(rows[i][i]) < 1e-9) return null;
        for (let r = 0; r < 6; r++) {
            if (r === i) continue;
            const factor = rows[r][i] / rows[i][i];
            for (let c = i; c < 7; c++) rows[r][c] -= factor * rows[i][c];
        }
    }
    return rows.map((row, i) => row[6] / row[i]);
}

/** Fotoğrafı bloklara böler; her blokta açık yarının ortalaması kağıt rengi sayılır. */
function readBlocks(data, width, height) {
    const cols = Math.min(40, Math.max(6, Math.round(width / 34)));
    const rows = Math.min(40, Math.max(6, Math.round(height / 34)));
    const blocks = [];
    const counts = new Uint32Array(256);
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const x0 = Math.floor((col * width) / cols), x1 = Math.floor(((col + 1) * width) / cols);
            const y0 = Math.floor((row * height) / rows), y1 = Math.floor(((row + 1) * height) / rows);
            const total = (x1 - x0) * (y1 - y0);
            if (!total) continue;
            counts.fill(0);
            for (let y = y0; y < y1; y++) {
                for (let x = x0; x < x1; x++) {
                    const i = (y * width + x) * 4;
                    counts[Math.round(luminance(data[i], data[i + 1], data[i + 2]))]++;
                }
            }
            const quantile = (share) => {
                let level = 0;
                for (let seen = counts[0]; seen < total * share && level < 255; seen += counts[level]) level++;
                return level;
            };
            const middle = quantile(0.5);
            const sum = [0, 0, 0];
            let n = 0;
            for (let y = y0; y < y1; y++) {
                for (let x = x0; x < x1; x++) {
                    const i = (y * width + x) * 4;
                    if (Math.round(luminance(data[i], data[i + 1], data[i + 2])) < middle) continue;
                    n++;
                    for (let c = 0; c < 3; c++) sum[c] += data[i + c];
                }
            }
            const color = sum.map((s) => s / n);
            blocks.push({ x: (col + 0.5) / cols, y: (row + 0.5) / rows, color, light: luminance(...color), noise: quantile(0.84) - middle });
        }
    }
    return blocks;
}

/** Koyu kalan bloklar (taralı alan, resim) elenerek yüzey yeniden uydurulur. Kağıt bulunamazsa null. */
function findPaper(blocks) {
    let paper = blocks;
    for (let i = 0; i < 12; i++) {
        const surface = fitSurface(paper, (b) => b.light);
        if (!surface) return null;
        const next = blocks.filter((b) => b.light > surfaceAt(surface, b.x, b.y) * 0.985 - 1);
        if (next.length < blocks.length * MIN_PAPER_SHARE) return null;
        if (next.length === paper.length) break;
        paper = next;
    }
    const light = paper.reduce((s, b) => s + b.light, 0) / paper.length;
    return light < MIN_PAPER_LIGHT ? null : paper;
}

/** Temizlenmiş yeni bir tuval döndürür. Fotoğraf filtreye uygun değilse null döner, fotoğraf olduğu gibi kalmalıdır. */
export function cleanDocument(source) {
    const { width, height } = source;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const image = ctx.getImageData(0, 0, width, height);
    const data = image.data;

    const paper = findPaper(readBlocks(data, width, height));
    if (!paper) return null;
    const surfaces = [0, 1, 2].map((c) => fitSurface(paper, (b) => b.color[c]));
    const noises = paper.map((b) => b.noise / b.light).sort((a, b) => a - b);
    const noise = noises[noises.length >> 1];

    // 1. Her nokta, o yerdeki kağıdın rengine bölünür: kağıt 1 olur
    const size = width * height;
    const rgb = new Float32Array(size * 3);
    const light = new Float32Array(size);
    const counts = new Uint32Array(256);
    let glowing = 0;
    for (let y = 0, p = 0; y < height; y++) {
        for (let x = 0; x < width; x++, p++) {
            for (let c = 0; c < 3; c++) rgb[p * 3 + c] = data[p * 4 + c] / Math.max(20, surfaceAt(surfaces[c], x / width, y / height));
            light[p] = luminance(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]);
            counts[Math.min(255, Math.max(0, Math.round(light[p] * 255)))]++;
            if (light[p] > 1.3) glowing++;
        }
    }
    // Zeminden belirgin açık yazı (renkli zemine beyaz yazı) beyazlatmada kaybolurdu
    if (glowing > size * 0.004) return null;

    // Sınır 1'e yakın durur ki açık tonlu taralı alan beyaza karışmasın
    const white = Math.min(0.98, Math.max(0.93, 1 - 0.8 * noise));
    let black = 0;
    for (let seen = counts[0]; black < 64 && seen < size * 0.01; seen += counts[black]) black++;
    black /= 255;

    // 2. Kumlanma: 5×5 komşudan yalnız benzer tondakilerin ortalaması alınır, kenarlar karışmaz
    const tolerance = Math.max(0.03, 3 * noise);
    const cleanRgb = new Float32Array(rgb);
    const cleanLight = new Float32Array(light);
    for (let y = 2; y < height - 2; y++) {
        for (let x = 2; x < width - 2; x++) {
            const p = y * width + x;
            const level = (light[p] * 2 + light[p - 1] + light[p + 1] + light[p - width] + light[p + width]) / 6;
            if (Math.abs(level - light[p]) > tolerance) continue;
            let n = 0, r = 0, g = 0, b = 0;
            for (let q = p - 2 * width; q <= p + 2 * width; q += width) {
                for (let i = q - 2; i <= q + 2; i++) {
                    if (Math.abs(light[i] - level) >= tolerance) continue;
                    n++;
                    r += rgb[i * 3];
                    g += rgb[i * 3 + 1];
                    b += rgb[i * 3 + 2];
                }
            }
            if (n < 3) continue;
            cleanRgb[p * 3] = r / n;
            cleanRgb[p * 3 + 1] = g / n;
            cleanRgb[p * 3 + 2] = b / n;
            cleanLight[p] = luminance(r, g, b) / n;
        }
    }

    // 3. Keskinleştirme (yalnız kumlanmadan büyük farklarda) ve kağıt beyaz, yazı siyah olacak biçimde açma
    const L = cleanLight;
    const w = width;
    for (let y = 0, p = 0; y < height; y++) {
        for (let x = 0; x < width; x++, p++) {
            let edge = 0;
            if (x > 1 && y > 1 && x < width - 2 && y < height - 2) {
                const soft = (4 * L[p] + 2 * (L[p - 1] + L[p + 1] + L[p - w] + L[p + w])
                    + L[p - w - 1] + L[p - w + 1] + L[p + w - 1] + L[p + w + 1]
                    + L[p - 2] + L[p + 2] + L[p - 2 * w] + L[p + 2 * w]) / 20;
                const diff = L[p] - soft;
                if (Math.abs(diff) > noise) edge = SHARPEN * (diff - Math.sign(diff) * noise);
            }
            for (let c = 0; c < 3; c++) data[p * 4 + c] = (255 * (cleanRgb[p * 3 + c] + edge - black)) / (white - black);
        }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
}
