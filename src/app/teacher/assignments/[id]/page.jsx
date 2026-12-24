'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import OpticalForm from '@/components/OpticalForm';
import { getAssignmentTests } from '@/lib/evaluate';
import Link from 'next/link';
import { Empty, Figures, LinkButton, Loading, Page, PageTitle, Panel, Score, scoreColor, Section, TopicTable } from '@/components/ui';
import { gradeLabel } from '@/lib/gradeLevel';

export default function AssignmentDetailPage() {
    const { id } = useParams();
    const { profile } = useAuth();
    const [assignment, setAssignment] = useState(null);
    const [assignedStudents, setAssignedStudents] = useState([]);
    const [submissions, setSubmissions] = useState([]);
    const [topics, setTopics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAnswerKey, setShowAnswerKey] = useState(false);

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

        const { data: asData } = await supabase
            .from('assignment_students')
            .select('student_id, users!assignment_students_student_id_fkey(name, class_level)')
            .eq('assignment_id', id);
        setAssignedStudents(asData || []);

        const { data: subData } = await supabase
            .from('submissions')
            .select('*, users!submissions_student_id_fkey(name, class_level)')
            .eq('assignment_id', id);
        setSubmissions(subData || []);

        // Konuları çek (cevap anahtarında referans edilen)
        if (profile) {
            const { data: topicsData } = await supabase
                .from('topics')
                .select('id, name')
                .eq('teacher_id', profile.id);
            setTopics(topicsData || []);
        }

        setLoading(false);
    };

    if (loading || !assignment) return <Loading />;

    // Test listesini çıkar
    const tests = getAssignmentTests(assignment);
    const isMultiTest = tests.length > 1;
    const totalQuestions = tests.reduce((sum, t) => sum + (Object.keys(t.answer_key || {}).length || t.question_count), 0);

    // İstatistikler
    const submittedCount = submissions.length;

    // Genel ortalama score.percentage kullan (hem eski hem yeni format)
    const avgScore = submissions.length > 0
        ? Math.round(submissions.reduce((acc, s) => acc + (s.score?.percentage || 0), 0) / submissions.length)
        : 0;

    const scoreDistribution = [
        { name: '0-25', value: submissions.filter(s => (s.score?.percentage || 0) <= 25).length },
        { name: '26-50', value: submissions.filter(s => (s.score?.percentage || 0) > 25 && (s.score?.percentage || 0) <= 50).length },
        { name: '51-75', value: submissions.filter(s => (s.score?.percentage || 0) > 50 && (s.score?.percentage || 0) <= 75).length },
        { name: '76-100', value: submissions.filter(s => (s.score?.percentage || 0) > 75).length },
    ];

    // Konu bazlı analiz — tüm testler üzerinden
    const allQuestionTopics = {};
    const allAnswerKeys = {};
    tests.forEach((test) => {
        const qt = test.question_topics || {};
        const ak = test.answer_key || {};
        for (const [qNum, topicId] of Object.entries(qt)) {
            if (topicId) {
                const key = `${test.id}_${qNum}`;
                allQuestionTopics[key] = topicId;
                allAnswerKeys[key] = ak[qNum];
            }
        }
    });
    const hasTopics = Object.values(allQuestionTopics).some(Boolean);

    const topicAnalysis = (() => {
        if (!hasTopics || submissions.length === 0) return [];

        const topicMap = {};
        for (const [compositeKey, topicId] of Object.entries(allQuestionTopics)) {
            if (!topicId) continue;
            if (!topicMap[topicId]) {
                topicMap[topicId] = { questions: [], correct: 0, total: 0 };
            }
            topicMap[topicId].questions.push(compositeKey);
        }

        for (const sub of submissions) {
            const studentAnswers = sub.answers || {};

            for (const [topicId, info] of Object.entries(topicMap)) {
                for (const compositeKey of info.questions) {
                    const lastUnderscore = compositeKey.lastIndexOf('_');
                    const testId = compositeKey.substring(0, lastUnderscore);
                    const qNum = compositeKey.substring(lastUnderscore + 1);
                    info.total++;

                    // Çoklu test: answers = { test_0: { 1: "A" }, ... }
                    // Eski format: answers = { 1: "A", ... }
                    let studentAnswer;
                    if (studentAnswers[testId] && typeof studentAnswers[testId] === 'object') {
                        studentAnswer = studentAnswers[testId][qNum];
                    } else {
                        // Eski format
                        studentAnswer = studentAnswers[qNum];
                    }

                    if (studentAnswer === allAnswerKeys[compositeKey]) {
                        info.correct++;
                    }
                }
            }
        }

        return Object.entries(topicMap)
            .map(([topicId, info]) => {
                const topic = topics.find((t) => t.id === topicId);
                return {
                    id: topicId,
                    name: topic?.name || 'Bilinmeyen',
                    percentage: info.total > 0 ? Math.round((info.correct / info.total) * 100) : 0,
                    correct: info.correct,
                    total: info.total,
                };
            })
            .sort((a, b) => a.percentage - b.percentage);
    })();

    const maxBucket = Math.max(1, ...scoreDistribution.map((b) => b.value));

    return (
        <Page>
            <PageTitle
                titleCase={false}
                back={{ href: '/teacher/assignments', label: 'Ödevler' }}
                lead={`${isMultiTest ? `${tests.length} test, ` : ''}${totalQuestions} soru${!isMultiTest ? `, ${assignment.option_count} şık` : ''}`}
                actions={<LinkButton href={`/teacher/assignments/${id}/edit`}>Ödevi düzenle</LinkButton>}
            >
                {assignment.title}
            </PageTitle>

            <Figures
                items={[
                    { label: 'Atanan', value: assignedStudents.length },
                    { label: 'Teslim eden', value: submittedCount },
                    { label: 'Bekleyen', value: assignedStudents.length - submittedCount },
                    ...(submittedCount > 0 ? [{ label: 'Ortalama başarı', value: `%${avgScore}`, color: scoreColor(avgScore) }] : []),
                ]}
            />

            <Section title="Öğrenci sonuçları">
                {assignedStudents.length === 0 ? (
                    <Empty>Bu ödev henüz bir öğrenciye atanmamış.</Empty>
                ) : (
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Öğrenci</th>
                                <th className="hidden sm:table-cell">Teslim</th>
                                <th className="num">Sonuç</th>
                            </tr>
                        </thead>
                        <tbody>
                            {assignedStudents.map((as) => {
                                const submission = submissions.find((s) => s.student_id === as.student_id);
                                const student = as.users;
                                const isLate = submission && assignment.due_date && new Date(submission.submitted_at) > new Date(assignment.due_date);
                                return (
                                    <tr key={as.student_id}>
                                        <td>
                                            <Link href={`/teacher/students/${as.student_id}`} className="row-name">{student?.name}</Link>
                                            {gradeLabel(student?.class_level) && <div className="text-caption">{gradeLabel(student.class_level)}</div>}
                                            {isLate && <div className="text-caption text-error-text sm:hidden">Geç teslim</div>}
                                        </td>
                                        <td className="hidden sm:table-cell">
                                            {submission ? new Date(submission.submitted_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) : ''}
                                            {isLate && <div className="text-caption text-error-text">Geç teslim</div>}
                                        </td>
                                        <td className="num">{submission ? <Score score={submission.score} /> : 'Bekliyor'}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </Section>

            {hasTopics && topicAnalysis.length > 0 && (
                <Section title="Konu başarıları">
                    <TopicTable rows={topicAnalysis} />
                </Section>
            )}

            {submissions.length > 0 && (
                <Section title="Puan dağılımı">
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Başarı yüzdesi</th>
                                <th className="w-[60%]"><span className="sr-only">Öğrenci sayısı çubuğu</span></th>
                                <th className="num">Öğrenci</th>
                            </tr>
                        </thead>
                        <tbody>
                            {scoreDistribution.map((bucket) => (
                                <tr key={bucket.name}>
                                    <td className="whitespace-nowrap text-ink">{bucket.name}</td>
                                    <td>
                                        <div className="h-5 bg-brand" style={{ width: `${(bucket.value / maxBucket) * 100}%` }} title={`${bucket.name}: ${bucket.value} öğrenci`} />
                                    </td>
                                    <td className="num text-ink">{bucket.value}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Section>
            )}

            <Section
                title="Cevap anahtarı"
                aside={
                    <LinkButton aria-expanded={showAnswerKey} onClick={() => setShowAnswerKey(!showAnswerKey)}>
                        {showAnswerKey ? 'Gizle' : 'Göster'}
                    </LinkButton>
                }
            >
                {showAnswerKey && (
                    <div className="space-y-4">
                        {tests.map((test, index) => {
                            const qt = test.question_topics || {};
                            return (
                                <Panel key={test.id}>
                                    {isMultiTest && (
                                        <p className="mb-4">
                                            <span className="font-display text-ink">{test.name || `Test ${index + 1}`}</span>, {test.question_count} soru, {test.option_count} şık
                                        </p>
                                    )}
                                    <OpticalForm
                                        questionCount={test.question_count}
                                        optionCount={test.option_count}
                                        mode="teacher"
                                        initialAnswers={test.answer_key}
                                        readOnly={true}
                                        showTopics={Object.values(qt).some(Boolean)}
                                        topics={topics}
                                        questionTopics={qt}
                                    />
                                </Panel>
                            );
                        })}
                    </div>
                )}
            </Section>
        </Page>
    );
}
