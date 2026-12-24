'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { listGradedQuestions } from '@/lib/evaluate';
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
                .select('*, assignments!submissions_assignment_id_fkey(id, title, question_count, option_count, answer_key, question_topics, tests)')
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

    const questions = useMemo(() => listGradedQuestions(submissions), [submissions]);

    // Öğrenci bazlı istatistikler
    const studentStats = useMemo(() => {
        return students.map(student => {
            const own = questions.filter(q => q.studentId === student.id);
            const correct = own.filter(q => q.result === 'correct').length;

            return {
                ...student,
                submissionCount: submissions.filter(sub => sub.student_id === student.id).length,
                totalQuestions: own.length,
                correct,
                percentage: own.length > 0 ? Math.round((correct / own.length) * 100) : null,
            };
        }).sort((a, b) => (b.percentage ?? -1) - (a.percentage ?? -1));
    }, [students, submissions, questions]);

    // Genel sınıf istatistikleri
    const classStats = useMemo(() => {
        const counts = { correct: 0, incorrect: 0, empty: 0 };
        for (const q of questions) counts[q.result]++;

        const totalQ = questions.length;
        const percentage = totalQ > 0 ? Math.round((counts.correct / totalQ) * 100) : 0;
        return { totalQ, ...counts, percentage, submissionCount: submissions.length };
    }, [submissions, questions]);

    // Konu bazlı istatistikler
    const topicStats = useMemo(() => {
        const topicMap = {};
        for (const { topicId, result } of questions) {
            if (!topicId) continue;
            topicMap[topicId] ??= { total: 0, correct: 0, incorrect: 0, empty: 0 };
            topicMap[topicId].total++;
            topicMap[topicId][result]++;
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
    }, [questions, topics]);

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
