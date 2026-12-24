'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import OpticalForm from '@/components/OpticalForm';
import { Button, Loading, Page, PageTitle, Panel, ResultBar, Score, scoreColor, Section } from '@/components/ui';
import { evaluateSubmission, evaluateMultiTestSubmission, getAssignmentTests } from '@/lib/evaluate';

export default function StudentAssignmentPage() {
    const { id } = useParams();
    const { profile } = useAuth();
    const [assignment, setAssignment] = useState(null);
    const [submission, setSubmission] = useState(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    // Çoklu test state
    const [tests, setTests] = useState([]);
    const [answersMap, setAnswersMap] = useState({});    // { test_0: { 1: "A", ... }, test_1: { ... } }
    const [feedbackMap, setFeedbackMap] = useState({});  // { test_0: { 1: "correct", ... }, ... }
    const [perTestScores, setPerTestScores] = useState([]);
    const [overallScore, setOverallScore] = useState(null);

    useEffect(() => {
        if (profile && id) fetchData();
    }, [profile, id]);

    const fetchData = async () => {
        setLoading(true);

        const { data: aData } = await supabase
            .from('assignments')
            .select('*')
            .eq('id', id)
            .single();
        setAssignment(aData);

        if (aData) {
            const assignmentTests = getAssignmentTests(aData);
            setTests(assignmentTests);

            // Daha önce çözülmüş mü kontrol et
            const { data: subData } = await supabase
                .from('submissions')
                .select('*')
                .eq('assignment_id', id)
                .eq('student_id', profile.id)
                .single();

            if (subData) {
                setSubmission(subData);

                // Eski format mı yoksa yeni format mı kontrol et
                const isMultiTest = assignmentTests.length > 1 || (aData.tests && Array.isArray(aData.tests));

                if (isMultiTest) {
                    // Yeni format: answers = { test_0: {...}, test_1: {...} }
                    // veya eski teslim ise düz obje olabilir
                    let savedAnswersMap = subData.answers;
                    if (savedAnswersMap && !savedAnswersMap['test_0'] && assignmentTests.length === 1) {
                        // Eski format cevapları tek teste çevir
                        savedAnswersMap = { 'test_0': savedAnswersMap };
                    }
                    setAnswersMap(savedAnswersMap || {});

                    const evaluation = evaluateMultiTestSubmission(savedAnswersMap || {}, assignmentTests);
                    const fbMap = {};
                    evaluation.perTest.forEach((pt) => {
                        fbMap[pt.testId] = pt.feedback;
                    });
                    setFeedbackMap(fbMap);
                    setPerTestScores(evaluation.perTest);
                    setOverallScore(evaluation.overall);
                } else {
                    // Tek test — eski format
                    const studentAnswers = subData.answers || {};
                    setAnswersMap({ 'test_0': studentAnswers });

                    const evaluation = evaluateSubmission(studentAnswers, assignmentTests[0].answer_key);
                    setFeedbackMap({ 'test_0': evaluation.feedback });
                    setPerTestScores([{ testId: 'test_0', testName: assignmentTests[0].name, score: evaluation.score, feedback: evaluation.feedback }]);
                    setOverallScore(evaluation.score);
                }
            }
        }
        setLoading(false);
    };

    const handleSubmit = async () => {
        if (submitting) return;

        // Validate: en az bir testte cevap girilmiş mi?
        const totalAnswered = Object.values(answersMap).reduce((sum, a) => sum + Object.keys(a || {}).length, 0);
        if (totalAnswered === 0) {
            alert('En az bir test için cevap girmelisiniz.');
            return;
        }

        setSubmitting(true);

        try {
            const isMultiTest = tests.length > 1 || (assignment.tests && Array.isArray(assignment.tests));

            let scoreToSave;
            let answersToSave;

            if (isMultiTest) {
                const evaluation = evaluateMultiTestSubmission(answersMap, tests);
                scoreToSave = {
                    ...evaluation.overall,
                    perTest: evaluation.perTest.map((pt) => ({
                        testId: pt.testId,
                        testName: pt.testName,
                        ...pt.score,
                    })),
                };
                answersToSave = answersMap;

                setFeedbackMap({});
                const fbMap = {};
                evaluation.perTest.forEach((pt) => {
                    fbMap[pt.testId] = pt.feedback;
                });
                setFeedbackMap(fbMap);
                setPerTestScores(evaluation.perTest);
                setOverallScore(evaluation.overall);
            } else {
                // Tek test uyumluluğu
                const singleAnswers = answersMap['test_0'] || {};
                const evaluation = evaluateSubmission(singleAnswers, tests[0].answer_key);
                scoreToSave = evaluation.score;
                answersToSave = singleAnswers;

                setFeedbackMap({ 'test_0': evaluation.feedback });
                setPerTestScores([{ testId: 'test_0', testName: tests[0].name, score: evaluation.score, feedback: evaluation.feedback }]);
                setOverallScore(evaluation.score);
            }

            const { data, error } = await supabase
                .from('submissions')
                .insert([{
                    assignment_id: id,
                    student_id: profile.id,
                    answers: answersToSave,
                    score: scoreToSave,
                }])
                .select()
                .single();

            if (error) throw error;

            setSubmission(data);
        } catch (err) {
            alert('Gönderim hatası: ' + err.message);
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

    if (loading || !assignment) return <Loading />;

    const isSubmitted = !!submission;
    const totalQuestions = tests.reduce((sum, t) => sum + (Object.keys(t.answer_key || {}).length || t.question_count), 0);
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
                            answerKey={isSubmitted ? test.answer_key : {}}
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
