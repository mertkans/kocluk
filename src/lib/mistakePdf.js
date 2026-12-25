// Seçilen sorulardan A4 çalışma kâğıdı hazırlar. Bütün iş tarayıcıda yapılır, sunucuda dosya saklanmaz.
import { apiFetch } from '@/lib/apiFetch';
import { fileToCanvas } from '@/lib/photo';
import { looksWide } from '@/lib/questionWidth';

// Ölçüler punto: 72 punto = 2,54 cm
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const BOTTOM = PAGE_H - 52;
const WIDTH = PAGE_W - 2 * MARGIN;
const COLUMN_GAP = 28;
const COLUMN_W = (WIDTH - COLUMN_GAP) / 2;
const LABEL_H = 18;
const GAP = 26;
// Yarım sayfanın en çok bu kadarını soru kaplar, kalanı çözüm içindir
const HALF_FILL = 0.72;
// Küçük fotoğraf bulanıklaşacak kadar büyütülmez (en az 110 nokta/inç)
const PT_PER_PIXEL = 72 / 110;

const INK = '#1e1e1e';
const BODY = '#5c5c5c';
const RULE = '#cbd5e0';

const FONTS = [
    ['Rubik', '/fonts/rubik-600.ttf'],
    ['Roboto', '/fonts/roboto-400.ttf'],
];

async function loadFont(path, signal) {
    const res = await fetch(path, { signal });
    if (!res.ok) throw new Error('PDF hazırlanamadı. Tekrar deneyin.');
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return binary;
}

/** Fotoğrafı PDF'in tanıdığı JPEG'e çevirir. Dosya artık yoksa null döner. */
async function loadPhoto(path, signal) {
    const res = await apiFetch(path, { signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Fotoğraflar alınamadı. Tekrar deneyin.');
    const canvas = await fileToCanvas(await res.blob());
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!jpeg) throw new Error('PDF hazırlanamadı. Tekrar deneyin.');
    return { bytes: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height, wide: looksWide(canvas) };
}

// photos: önceki hazırlamada inenler; düzen değişince yeniden indirilmez
async function loadPhotos(questions, photos, photoPath, signal, onProgress) {
    const queue = questions.filter((q) => !photos.get(q.id));
    let done = questions.length - queue.length;
    const worker = async () => {
        for (let q = queue.shift(); q; q = queue.shift()) {
            photos.set(q.id, await loadPhoto(photoPath(q.id), signal));
            onProgress(++done);
        }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
}

function fit(photo, maxWidth, maxHeight) {
    const scale = Math.min(PT_PER_PIXEL, maxWidth / photo.width, maxHeight / photo.height);
    return { width: photo.width * scale, height: photo.height * scale };
}

/**
 * layout: 'columns' (iki sütun, sık) ya da 'space' (sayfada iki soru, çözüm boşluklu)
 * widths: elle düzeltilen genişlikler { [soru kimliği]: true (geniş) | false }; ötekiler fotoğraftan anlaşılır
 * photos: indirilen fotoğrafların tutulduğu Map
 * @returns {Promise<{ blob: Blob, pages: number, items: { q: object, number: number, wide: boolean }[], missing: number }>}
 */
export async function buildMistakePdf({ questions, photoPath, studentName, grade, layout, answerKey, widths, photos, signal, onProgress }) {
    const [{ jsPDF }, fonts] = await Promise.all([
        import('jspdf'),
        Promise.all(FONTS.map(([, path]) => loadFont(path, signal))),
        loadPhotos(questions, photos, photoPath, signal, onProgress),
    ]);

    const items = questions
        .filter((q) => photos.get(q.id))
        .map((q) => ({ q, wide: widths[q.id] ?? photos.get(q.id).wide }))
        // Geniş sorular dersin sonunda: sütunlar gereksiz yere bölünmesin
        .sort((a, b) => a.q.subject.localeCompare(b.q.subject, 'tr') || a.wide - b.wide || a.q.created_at.localeCompare(b.q.created_at))
        .map((item, i) => ({ ...item, number: i + 1 }));
    if (!items.length) throw new Error('Seçtiğiniz soruların fotoğrafı bulunamadı.');

    const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
    FONTS.forEach(([name], i) => {
        doc.addFileToVFS(`${name}.ttf`, fonts[i]);
        doc.addFont(`${name}.ttf`, name, 'normal');
    });
    const title = `Hata Defteri, ${studentName}`;
    doc.setProperties({ title, creator: 'ozel.dersi.tr' });
    doc.setLanguage('tr');
    doc.setLineWidth(0.6);
    doc.setDrawColor(RULE);

    const style = (font, size, color) => { doc.setFont(font, 'normal'); doc.setFontSize(size); doc.setTextColor(color); };
    const heading = (text, details) => {
        style('Rubik', 18, INK);
        const lines = doc.splitTextToSize(text, WIDTH);
        doc.text(lines, MARGIN, MARGIN + 14);
        let y = MARGIN + 14 + (lines.length - 1) * 21;
        style('Roboto', 10, BODY);
        doc.text(details, MARGIN, y += 17);
        doc.line(MARGIN, y += 12, PAGE_W - MARGIN, y);
        return y + 18;
    };
    const drawQuestion = ({ q, number }, x, y, maxWidth, maxHeight) => {
        style('Rubik', 11, INK);
        doc.text(`${number}. ${q.subject}`, x, y + 9);
        const photo = photos.get(q.id);
        const { width, height } = fit(photo, maxWidth, maxHeight - LABEL_H);
        doc.addImage(photo.bytes, 'JPEG', x, y + LABEL_H, width, height, q.id);
    };

    const date = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
    let top = heading(studentName, ['Hata Defteri', grade, date, `${items.length} soru`].filter(Boolean).join('   |   '));

    const newPage = () => {
        doc.addPage();
        top = MARGIN;
    };
    if (layout === 'columns') {
        const tallest = BOTTOM - MARGIN - LABEL_H;
        const heightOf = (item) => LABEL_H + fit(photos.get(item.q.id), item.wide ? WIDTH : COLUMN_W, tallest).height;
        const stack = (list) => list.reduce((sum, item) => sum + heightOf(item) + GAP, -GAP);
        const drawColumn = (list, x) => {
            let y = top;
            for (const item of list) {
                drawQuestion(item, x, y, COLUMN_W, BOTTOM - y);
                y += heightOf(item) + GAP;
            }
        };
        // Sayfanın kalanına sığan en uzun baş kısım (sayfa boşsa en az bir soru)
        const take = (list, atTop) => {
            let count = 0;
            while (count < list.length && stack(list.slice(0, count + 1)) <= BOTTOM - top) count++;
            return count || (atTop && list.length ? 1 : 0);
        };

        let pageTop = top;
        const nextPage = () => {
            newPage();
            pageTop = top;
        };
        // Dar sorular iki sütuna akar. Geniş soru gelince sütunlar dengelenip kapanır, altında yeniden başlar.
        const flow = (list) => {
            while (list.length) {
                const atTop = top === pageTop;
                const left = take(list, atTop);
                const right = left ? take(list.slice(left), atTop) : 0;
                if (!left || (!right && list.length > 1 && !atTop)) {
                    nextPage();
                    continue;
                }
                let split = left;
                const rest = left + right;
                if (rest === list.length) {
                    // Hepsi sığdı: iki sütunun boyu birbirine en yakın olacak yerden bölünür
                    const tallestSide = (at) => Math.max(stack(list.slice(0, at)), at < rest ? stack(list.slice(at)) : 0);
                    for (let at = left; at > 0; at--) if (tallestSide(at) < tallestSide(split)) split = at;
                }
                const columns = [list.slice(0, split), list.slice(split, rest)];
                drawColumn(columns[0], MARGIN);
                drawColumn(columns[1], MARGIN + COLUMN_W + COLUMN_GAP);
                const end = Math.min(BOTTOM, top + Math.max(...columns.filter((c) => c.length).map(stack)));
                if (columns[1].length) doc.line(PAGE_W / 2, top, PAGE_W / 2, end);
                top = end + GAP;
                list = list.slice(rest);
                if (list.length) nextPage();
            }
        };

        let narrow = [];
        for (const item of items) {
            if (!item.wide) {
                narrow.push(item);
                continue;
            }
            flow(narrow);
            narrow = [];
            if (top > pageTop && top + heightOf(item) > BOTTOM) nextPage();
            drawQuestion(item, MARGIN, top, WIDTH, BOTTOM - top);
            top += heightOf(item) + GAP;
        }
        flow(narrow);
    } else {
        let half = 0;
        for (const item of items) {
            const photo = photos.get(item.q.id);
            if (half === 2) {
                newPage();
                half = 0;
            }
            // Dar sorunun sağında da çözüm için yer kalır
            const maxWidth = item.wide ? WIDTH : WIDTH * 0.68;
            const fullWidth = item.wide ? WIDTH : COLUMN_W;
            const inHalf = fit(photo, maxWidth, ((BOTTOM - top) / 2) * HALF_FILL - LABEL_H).width;
            // Yarım sayfada okunmayacak kadar küçülen uzun soru bir sayfayı tek başına alır
            if (inHalf < 0.65 * fit(photo, fullWidth, BOTTOM - MARGIN - LABEL_H).width) {
                if (half) newPage();
                drawQuestion(item, MARGIN, top, fullWidth, BOTTOM - top);
                half = 2;
                continue;
            }
            const slot = (BOTTOM - top) / 2;
            const y = top + half * slot;
            if (half) doc.line(MARGIN, y - 10, PAGE_W - MARGIN, y - 10);
            drawQuestion(item, MARGIN, y, maxWidth, slot * HALF_FILL);
            half++;
        }
    }

    if (answerKey) {
        // Ayrı sayfada: sorular cevapsız verilebilsin
        const columns = [['No', 0, 30], ['Ders', 36, 90], ['Konu', 134, 156], ['Kaynak', 298, 150], ['Cevap', 466, 49]];
        const head = () => {
            doc.addPage();
            const y = heading('Cevap Anahtarı', studentName);
            style('Rubik', 10, INK);
            columns.forEach(([label, x]) => doc.text(label, MARGIN + x, y));
            return y + 20;
        };
        let y = head();
        items.forEach(({ q, number }) => {
            style('Roboto', 10, INK);
            const cells = [`${number}`, q.subject, q.topic || '', q.source || '', q.correct_answer || '–']
                .map((value, c) => doc.splitTextToSize(value, columns[c][2]));
            const height = Math.max(...cells.map((lines) => lines.length)) * 11.5;
            if (y + height > BOTTOM) {
                y = head();
                style('Roboto', 10, INK);
            }
            cells.forEach((lines, c) => doc.text(lines, MARGIN + columns[c][1], y));
            doc.line(MARGIN, y + height - 6, PAGE_W - MARGIN, y + height - 6);
            y += height + 8;
        });
    }

    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
        doc.setPage(page);
        style('Roboto', 9, BODY);
        doc.text('ozel.dersi.tr', MARGIN, PAGE_H - 28);
        doc.text(`${page} / ${pages}`, PAGE_W - MARGIN, PAGE_H - 28, { align: 'right' });
    }
    return { blob: doc.output('blob'), pages, items, missing: questions.length - items.length };
}
