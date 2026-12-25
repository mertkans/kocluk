// Hata defterinin ortak sabitleri: hem tarayıcı hem sunucu kullanır.
import { optionCountFor, parseGrade } from '@/lib/gradeLevel';

export const ERROR_TYPES = [
    { value: 'konu', label: 'Konuyu bilmiyordum', short: 'Konu eksiği' },
    { value: 'islem', label: 'İşlem hatası yaptım', short: 'İşlem hatası' },
    { value: 'okuma', label: 'Yanlış okudum', short: 'Yanlış okuma' },
    { value: 'sure', label: 'Süre yetmedi', short: 'Süre yetmedi' },
];
export const errorTypeLabel = (value) => ERROR_TYPES.find((t) => t.value === value)?.short || '';

const MIDDLE_SCHOOL = ['Matematik', 'Türkçe', 'Fen Bilimleri', 'Sosyal Bilgiler', 'T.C. İnkılap Tarihi', 'İngilizce', 'Din Kültürü'];
const HIGH_SCHOOL = ['Matematik', 'Geometri', 'Fizik', 'Kimya', 'Biyoloji', 'Türkçe', 'Edebiyat', 'Tarih', 'Coğrafya', 'Felsefe', 'Din Kültürü', 'İngilizce'];

/** Sınıf seviyesi girilmemişse lise listesi ve 5 şık kullanılır. */
export function subjectsFor(classLevel) {
    if (optionCountFor(classLevel) !== 4) return HIGH_SCHOOL;
    // İnkılap Tarihi 8. sınıfta Sosyal Bilgiler'in yerini alır
    const other = parseGrade(classLevel) === '8' ? 'Sosyal Bilgiler' : 'T.C. İnkılap Tarihi';
    return MIDDLE_SCHOOL.filter((s) => s !== other);
}
export const ALL_SUBJECTS = [...new Set([...MIDDLE_SCHOOL, ...HIGH_SCHOOL])];

export const mistakeOptionCount = (classLevel) => optionCountFor(classLevel) ?? 5;

// Yeni soru 3 gün sonra, ilk doğrudan sonra 10, ikinciden sonra 30 gün geçince sorulur.
export const REVIEW_GAPS = [3, 10, 30];
export const MAX_ACTIVE = 200;
export const PHOTO_KEEP_DAYS = 30;
export const MAX_TAG_LENGTH = 80;
// Telefonda hazırlanabilsin ve dosya kolay gönderilebilsin diye
export const MAX_PDF_QUESTIONS = 60;
export const MAX_PHOTO_BYTES = 600 * 1024;

/** Etkin tarihleri yyyy-MM-dd olarak gün kaydırır (saat diliminden bağımsız). */
export function addDaysIso(iso, days) {
    const date = new Date(`${iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

/** Bir tekrarın sonucuna göre sorunun yeni durumu. */
export function applyReview(question, correct, today, now = new Date()) {
    const streak = correct ? question.streak + 1 : 0;
    const learned = streak >= REVIEW_GAPS.length;
    return {
        streak,
        next_review: learned ? null : addDaysIso(today, REVIEW_GAPS[streak]),
        learned_at: learned ? now.toISOString() : null,
        review_count: question.review_count + 1,
        wrong_count: question.wrong_count + (correct ? 0 : 1),
        last_correct: correct,
        last_reviewed_at: now.toISOString(),
    };
}

export const isDue = (q, today) => !q.learned_at && q.next_review <= today;

/** Her ders için soru sayısı ve en sık hata türü; en çok sorusu olan ders üstte. */
export function summarizeBySubject(questions) {
    const subjects = new Map();
    for (const q of questions) {
        if (!subjects.has(q.subject)) subjects.set(q.subject, { subject: q.subject, total: 0, counts: {} });
        const row = subjects.get(q.subject);
        row.total++;
        row.counts[q.error_type] = (row.counts[q.error_type] || 0) + 1;
    }
    return [...subjects.values()]
        .map((row) => {
            const max = Math.max(...Object.values(row.counts));
            return { ...row, max, top: ERROR_TYPES.filter((t) => row.counts[t.value] === max) };
        })
        .sort((a, b) => b.total - a.total || a.subject.localeCompare(b.subject, 'tr'));
}
