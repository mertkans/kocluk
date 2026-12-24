import 'server-only';
import { getAssignmentTests } from '@/lib/evaluate';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

/** Ödevin öğrenciye gönderilen hâli. Cevap anahtarı yalnız teslimden sonra eklenir. */
export function toStudentView(assignment, withAnswerKey = false) {
    return {
        id: assignment.id,
        title: assignment.title,
        due_date: assignment.due_date,
        created_at: assignment.created_at,
        question_count: assignment.question_count,
        option_count: assignment.option_count,
        tests: getAssignmentTests(assignment).map((test) => ({
            id: test.id,
            name: test.name,
            question_count: test.question_count,
            option_count: test.option_count,
            scored_count: Object.keys(test.answer_key || {}).length || test.question_count,
            ...(withAnswerKey && { answer_key: test.answer_key || {} }),
        })),
    };
}

/** Gelen cevaplardan yalnız ödevde gerçekten bulunan soru ve şıkları alır. */
export function cleanAnswers(raw, tests) {
    const cleaned = {};
    for (const test of tests) {
        const given = raw?.[test.id];
        const options = LETTERS.slice(0, test.option_count);
        cleaned[test.id] = {};
        if (!given || typeof given !== 'object') continue;
        for (let q = 1; q <= test.question_count; q++) {
            if (options.includes(given[q])) cleaned[test.id][q] = given[q];
        }
    }
    return cleaned;
}
