'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { Empty, Figures, LinkButton, Loading, Page, PageTitle, Panel, ResultBar, scoreColor, Section, TopicTable } from '@/components/ui';

export default function ClassDetailPage() {
    const { id } = useParams();
    const { profile } = useAuth();
    const [classInfo, setClassInfo] = useState(null);
    const [students, setStudents] = useState([]);
    const [submissions, setSubmissions] = useState([]);
    const [topics, setTopics] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (profile && id) fetchData();
    }, [profile, id]);

    const fetchData = async () => {
        setLoading(true);

        // Sınıf bilgisi
        const { data: cls } = await supabase
            .from('classes')
            .select('*')
            .eq('id', id)
            .single();
        setClassInfo(cls);

        // Sınıftaki öğrenciler
        const { data: studentData } = await supabase
            .from('users')
            .select('id, name, email, class_id')
            .eq('role', 'student')
            .eq('class_id', id);
        setStudents(studentData || []);

        // Tüm öğrencilerin submissionları
        const studentIds = (studentData || []).map(s => s.id);
        if (studentIds.length > 0) {
            const { data: subData } = await supabase
                .from('submissions')
                .select('*, assignments!submissions_assignment_id_fkey(id, title, question_count, answer_key, question_topics)')
                .in('student_id', studentIds);
            setSubmissions(subData || []);
        }

        // Konular
        const { data: topicsData } = await supabase
            .from('topics')
            .select('id, name')
            .eq('teacher_id', profile.id);
        setTopics(topicsData || []);

        setLoading(false);
    };

    // Öğrenci bazlı istatistikler
    const studentStats = useMemo(() => {
        return students.map(student => {
            const subs = submissions.filter(sub => sub.student_id === student.id);
            let totalQ = 0, correct = 0;

            for (const sub of subs) {
                const assignment = sub.assignments;
                if (!assignment) continue;
                const answerKey = assignment.answer_key || {};
                const studentAnswers = sub.answers || {};

                for (const [qNum, correctAns] of Object.entries(answerKey)) {
                    totalQ++;
                    if (studentAnswers[qNum] === correctAns) correct++;
                }
            }

            return {
                ...student,
                submissionCount: subs.length,
                totalQuestions: totalQ,
                correct,
                percentage: totalQ > 0 ? Math.round((correct / totalQ) * 100) : null,
            };
        }).sort((a, b) => (b.percentage ?? -1) - (a.percentage ?? -1));
    }, [students, submissions]);

    // Genel sınıf istatistikleri
    const classStats = useMemo(() => {
        let totalQ = 0, correct = 0, incorrect = 0, empty = 0;

        for (const sub of submissions) {
            const assignment = sub.assignments;
            if (!assignment) continue;
            const answerKey = assignment.answer_key || {};
            const studentAnswers = sub.answers || {};

            for (const [qNum, correctAns] of Object.entries(answerKey)) {
                totalQ++;
                const sa = studentAnswers[qNum];
                if (!sa) empty++;
                else if (sa === correctAns) correct++;
                else incorrect++;
            }
        }

        const percentage = totalQ > 0 ? Math.round((correct / totalQ) * 100) : 0;
        return { totalQ, correct, incorrect, empty, percentage, submissionCount: submissions.length };
    }, [submissions]);

    // Konu bazlı istatistikler
    const topicStats = useMemo(() => {
        const topicMap = {};

        for (const sub of submissions) {
            const assignment = sub.assignments;
            if (!assignment) continue;
            const answerKey = assignment.answer_key || {};
            const questionTopics = assignment.question_topics || {};
            const studentAnswers = sub.answers || {};

            for (const [qNum, correctAns] of Object.entries(answerKey)) {
                const topicId = questionTopics[qNum];
                if (!topicId) continue;

                if (!topicMap[topicId]) {
                    topicMap[topicId] = { total: 0, correct: 0, incorrect: 0, empty: 0 };
                }

                const sa = studentAnswers[qNum];
                topicMap[topicId].total++;
                if (!sa) topicMap[topicId].empty++;
                else if (sa === correctAns) topicMap[topicId].correct++;
                else topicMap[topicId].incorrect++;
            }
        }

        return Object.entries(topicMap)
            .map(([topicId, stats]) => {
                const topic = topics.find(t => t.id === topicId);
                return {
                    id: topicId,
                    name: topic?.name || 'Bilinmeyen',
                    ...stats,
                    percentage: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
                };
            })
            .sort((a, b) => a.percentage - b.percentage);
    }, [submissions, topics]);

    if (loading || !classInfo) return <Loading />;

    return (
        <Page>
            <PageTitle titleCase={false} back={{ href: '/teacher/classes', label: 'Sınıflar' }}>{classInfo.name}</PageTitle>

            <Figures
                items={[
                    { label: 'Öğrenci', value: students.length },
                    { label: 'Teslim', value: classStats.submissionCount },
                    ...(classStats.totalQ > 0 ? [{ label: 'Ortalama başarı', value: `%${classStats.percentage}`, color: scoreColor(classStats.percentage) }] : []),
                ]}
            />

            {classStats.totalQ > 0 && (
                <Section title="Cevapların dağılımı">
                    <Panel><ResultBar correct={classStats.correct} incorrect={classStats.incorrect} empty={classStats.empty} /></Panel>
                </Section>
            )}

            <Section title="Öğrenciler">
                {studentStats.length === 0 ? (
                    <Empty action={<LinkButton href="/teacher/students">Öğrenci ekleyin</LinkButton>}>Bu sınıfta henüz öğrenci yok.</Empty>
                ) : (
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Öğrenci</th>
                                <th className="num">Teslim</th>
                                <th className="num hidden sm:table-cell">Soru</th>
                                <th className="num">Başarı</th>
                            </tr>
                        </thead>
                        <tbody>
                            {studentStats.map((s) => (
                                <tr key={s.id}>
                                    <td><Link href={`/teacher/students/${s.id}`} className="row-name">{s.name}</Link></td>
                                    <td className="num">{s.submissionCount}</td>
                                    <td className="num hidden sm:table-cell">{s.totalQuestions}</td>
                                    <td className={`num ${s.percentage != null ? scoreColor(s.percentage) : ''}`}>{s.percentage != null ? `%${s.percentage}` : 'Teslim yok'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Section>

            {topicStats.length > 0 && (
                <Section title="Konu başarıları">
                    <TopicTable rows={topicStats} />
                </Section>
            )}
        </Page>
    );
}
