'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { apiFetch } from '@/lib/apiFetch';
import OpticalForm from '@/components/OpticalForm';
import { Button, LoadError, Loading, Page, PageTitle, Panel, ResultBar, Score, scoreColor, Section } from '@/components/ui';
import { evaluateMultiTestSubmission } from '@/lib/evaluate';

export default function StudentAssignmentPage() {
    const { id } = useParams();
    const { profile } = useAuth();
    const [assignment, setAssignment] = useState(null);
    const [submission, setSubmission] = useState(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    // Çoklu test state
    const [tests, setTests] = useState([]);
    const [answersMap, setAnswersMap] = useState({});    // { test_0: { 1: "A", ... }, test_1: { ... } }
    const [feedbackMap, setFeedbackMap] = useState({});  // { test_0: { 1: "correct", ... }, ... }
    const [perTestScores, setPerTestScores] = useState([]);
    const [overallScore, setOverallScore] = useState(null);

    useEffect(() => {
        if (profile && id) fetchData();
    }, [profile, id]);

    // Teslim edilmişse yanıtta cevap anahtarı da gelir; sonuç ona göre gösterilir.
    const showAssignment = ({ assignment, submission }) => {
        setAssignment(assignment);
        setTests(assignment.tests);
        setSubmission(submission);
        if (!submission) return;

        const saved = submission.answers || {};
        const isPerTest = assignment.tests.some((t) => t.id in saved);
        const savedMap = isPerTest ? saved : { [assignment.tests[0].id]: saved }; // eski teslimler düz nesne
        const { perTest, overall } = evaluateMultiTestSubmission(savedMap, assignment.tests);

        setAnswersMap(savedMap);
        setFeedbackMap(Object.fromEntries(perTest.map((t) => [t.testId, t.feedback])));
        setPerTestScores(perTest);
        setOverallScore(overall);
    };

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiFetch(`/api/student/assignments/${id}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            showAssignment(data);
        } catch (err) {
            setError(err.message);
        }
        setLoading(false);
    };

    const handleSubmit = async () => {
        if (submitting) return;
        setSubmitting(true);
        try {
            const res = await apiFetch(`/api/student/assignments/${id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ answers: answersMap }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            showAssignment(data);
        } catch (err) {
            alert('Gönderilemedi: ' + err.message);
        }
        setSubmitting(false);
    };

    // Test cevaplarını güncelleme (form onSubmit callback)
    const handleTestAnswersChange = (testId, answers) => {
        setAnswersMap((prev) => ({
            ...prev,
            [testId]: answers,
        }));
    };

    if (error) return <LoadError message={error} onRetry={fetchData} />;
    if (loading || !assignment) return <Loading />;

    const isSubmitted = !!submission;
    const totalQuestions = tests.reduce((sum, t) => sum + t.scored_count, 0);
    const totalAnswered = Object.values(answersMap).reduce((sum, a) => sum + Object.keys(a || {}).length, 0);

    return (
        <Page narrow>
            <PageTitle
                titleCase={false}
                back={{ href: '/student', label: 'Ödevlerim' }}
                lead={`${tests.length > 1 ? `${tests.length} test, ` : ''}${totalQuestions} soru`}
            >
                {assignment.title}
            </PageTitle>

            {isSubmitted && overallScore && (
                <Section title="Sonucunuz">
                    <Panel>
                        <p className={`mb-4 font-display text-[52px] leading-[60px] font-semibold ${scoreColor(overallScore.percentage)}`}>%{overallScore.percentage}</p>
                        <ResultBar correct={overallScore.correct} incorrect={overallScore.incorrect} empty={overallScore.empty} />
                    </Panel>

                    {perTestScores.length > 1 && (
                        <table className="tbl mt-4">
                            <thead>
                                <tr>
                                    <th>Test</th>
                                    <th className="num">Sonuç</th>
                                </tr>
                            </thead>
                            <tbody>
                                {perTestScores.map((pt) => (
                                    <tr key={pt.testId}>
                                        <td className="text-ink [overflow-wrap:anywhere]">{pt.testName}</td>
                                        <td className="num"><Score score={pt.score} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Section>
            )}

            {tests.map((test, index) => (
                <section key={test.id}>
                    {tests.length > 1 && (
                        <div className="mb-4">
                            <h2 className="text-title [overflow-wrap:anywhere]">{test.name || `Test ${index + 1}`}</h2>
                            <p>{test.question_count} soru, {test.option_count} şık</p>
                        </div>
                    )}
                    <Panel className="px-4! sm:px-10!">
                        <OpticalForm
                            questionCount={test.question_count}
                            optionCount={test.option_count}
                            mode="student"
                            initialAnswers={answersMap[test.id] || {}}
                            readOnly={isSubmitted}
                            feedback={feedbackMap[test.id] || {}}
                            answerKey={test.answer_key || {}}
                            onChange={(answers) => handleTestAnswersChange(test.id, answers)}
                            hideSubmit={true}
                        />
                    </Panel>
                </section>
            ))}

            {!isSubmitted && (
                <div className="sticky bottom-0 z-10 flex items-center justify-between gap-4 border-t border-ink bg-surface-raised px-4 py-4 sm:px-10">
                    <p><span className="text-ink tabular-nums">{totalAnswered} / {totalQuestions}</span><span className="max-sm:sr-only"> soru işaretli</span></p>
                    <Button onClick={handleSubmit} disabled={submitting || totalAnswered === 0}>
                        {submitting ? 'Gönderiliyor…' : 'Cevaplarımı gönder'}
                    </Button>
                </div>
            )}

            {submitting && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
                    <p role="status" className="bg-surface-raised px-10 py-8 text-ink">Cevaplarınız gönderiliyor…</p>
                </div>
            )}
        </Page>
    );
}
