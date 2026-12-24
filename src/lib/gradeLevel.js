// Sınıf seviyesi users.class_level alanında tutulur: '5' … '12' ya da 'mezun'.
// Şık sayısı elle seçilmez, buradan gelir: 5–8. sınıf 4 şık, 9. sınıf ve üzeri 5 şık.

export const GRADE_LEVELS = ['5', '6', '7', '8', '9', '10', '11', '12', 'mezun'];

export const OPTION_GROUPS = [
    { value: 4, label: '5–8. sınıf (4 şık)' },
    { value: 5, label: '9–12. sınıf, mezun (5 şık)' },
];

// Eski kayıtlarda '10-A' gibi serbest metin olabilir; baştaki sayı seviyeyi verir.
export function parseGrade(value) {
    const raw = String(value ?? '').trim().toLowerCase();
    if (raw === 'mezun') return raw;
    const grade = String(parseInt(raw, 10));
    return GRADE_LEVELS.includes(grade) ? grade : '';
}

export function gradeLabel(value) {
    const grade = parseGrade(value);
    if (!grade) return '';
    return grade === 'mezun' ? 'Mezun' : `${grade}. sınıf`;
}

/** @returns {4 | 5 | null} seviye girilmemişse null */
export function optionCountFor(value) {
    const grade = parseGrade(value);
    if (!grade) return null;
    return Number(grade) <= 8 ? 4 : 5;
}

// Seçilen şık sayısına uymayan cevapları (4 şıklı testte E) ayıklar.
export function keepValidAnswers(answers, optionCount) {
    const letters = ['A', 'B', 'C', 'D', 'E'].slice(0, optionCount);
    return Object.fromEntries(Object.entries(answers || {}).filter(([, answer]) => letters.includes(answer)));
}
