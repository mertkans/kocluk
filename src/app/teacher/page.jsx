'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { assignmentSummary, Button, Empty, Figures, LinkButton, LoadError, Loading, Page, PageTitle, Section } from '@/components/ui';

export default function TeacherPage() {
    const { profile } = useAuth();
    const [stats, setStats] = useState({ studentCount: 0, assignmentCount: 0, submissionCount: 0 });
    const [recentAssignments, setRecentAssignments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!profile) return;
        fetchData();
    }, [profile]);

    const fetchData = async () => {
        setLoading(true);
        setError(null);

        try {
            // Ödevleri çek (son 5 tanesi)
            const { data: assignmentsData, error: aError } = await supabase
                .from('assignments')
                .select('*, assignment_students(student_id), submissions(id)')
                .eq('teacher_id', profile.id)
                .order('created_at', { ascending: false })
                .limit(5);

            if (aError) throw aError;

            const allAssignments = assignmentsData || [];
            setRecentAssignments(allAssignments);

            // Toplam ödev sayısı
            const { count: assignmentCount, error: countError } = await supabase
                .from('assignments')
                .select('*', { count: 'exact', head: true })
                .eq('teacher_id', profile.id);
            
            if (countError) throw countError;

            // Öğrenci sayısını çek
            const { count: studentCount, error: sCountError } = await supabase
                .from('users')
                .select('*', { count: 'exact', head: true })
                .eq('role', 'student')
                .eq('created_by', profile.id);
            
            if (sCountError) throw sCountError;

            // Toplam teslim sayısı
            const totalSubmissions = allAssignments.reduce((acc, a) => acc + (a.submissions?.length || 0), 0);

            setStats({
                studentCount: studentCount || 0,
                assignmentCount: assignmentCount || 0,
                submissionCount: totalSubmissions,
            });
        } catch (err) {
            console.error('Veri çekme hatası:', err);
            setError(err.message || 'Veritabanına bağlanılamadı');
        } finally {
            setLoading(false);
        }
    };

    if (loading) return <Loading />;
    if (error) return <LoadError message={error} onRetry={fetchData} />;

    return (
        <Page>
            <PageTitle actions={<Button href="/teacher/assignments/new">Yeni ödev</Button>}>Ana sayfa</PageTitle>

            <Figures
                items={[
                    { label: 'Öğrenci', value: stats.studentCount },
                    { label: 'Ödev', value: stats.assignmentCount },
                    { label: 'Son 5 ödeve gelen teslim', value: stats.submissionCount },
                ]}
            />

            <Section
                title="Son ödevler"
                aside={stats.assignmentCount > 0 && <LinkButton href="/teacher/assignments">Tüm ödevler</LinkButton>}
            >
                {recentAssignments.length === 0 ? (
                    <Empty action={<LinkButton href="/teacher/assignments/new">İlk ödevinizi oluşturun</LinkButton>}>
                        Henüz ödev oluşturmadınız. Ödevler, öğrencilerinizin teslimleriyle birlikte burada listelenir.
                    </Empty>
                ) : (
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Ödev</th>
                                <th className="hidden sm:table-cell">İçerik</th>
                                <th className="num">Teslim</th>
                            </tr>
                        </thead>
                        <tbody>
                            {recentAssignments.map((a) => (
                                <tr key={a.id}>
                                    <td>
                                        <Link href={`/teacher/assignments/${a.id}`} className="row-name">{a.title}</Link>
                                        <div className="text-caption sm:hidden">{assignmentSummary(a)}</div>
                                    </td>
                                    <td className="hidden sm:table-cell">{assignmentSummary(a)}</td>
                                    <td className="num">
                                        <span className="text-ink">{a.submissions?.length || 0}</span> / {a.assignment_students?.length || 0}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Section>
        </Page>
    );
}
