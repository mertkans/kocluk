'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { assignmentSummary, Button, Empty, LinkButton, LoadError, Loading, Page, PageTitle, Score, Section } from '@/components/ui';

export default function StudentDashboard() {
    const { profile } = useAuth();
    const [assignments, setAssignments] = useState([]);
    const [submissions, setSubmissions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (profile) fetchData();
    }, [profile]);

    const fetchData = async () => {
        setLoading(true);
        setError(null);

        try {
            // Bana atanan ödevleri çek
            const { data: asData, error: asError } = await supabase
                .from('assignment_students')
                .select('assignment_id, assignments(*)')
                .eq('student_id', profile.id);
            
            if (asError) throw asError;

            const assignmentList = (asData || []).map((a) => a.assignments).filter(Boolean);
            setAssignments(assignmentList);

            // Teslim ettiğim ödevleri çek
            const { data: subData, error: subError } = await supabase
                .from('submissions')
                .select('assignment_id, score')
                .eq('student_id', profile.id);
            
            if (subError) throw subError;

            setSubmissions(subData || []);
        } catch (err) {
            console.error('Öğrenci verisi çekme hatası:', err);
            setError(err.message || 'Ödevlerinizi yüklerken bir sorun oluştu.');
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <Loading>
                Ödevleriniz yükleniyor… Uzun sürerse <LinkButton onClick={() => window.location.reload()}>sayfayı yenileyin</LinkButton>.
            </Loading>
        );
    }

    if (error) return <LoadError message={error} onRetry={fetchData} />;

    const submittedIds = new Set(submissions.map((s) => s.assignment_id));
    const pending = assignments.filter((a) => !submittedIds.has(a.id));
    const completed = assignments.filter((a) => submittedIds.has(a.id));

    return (
        <Page narrow>
            <PageTitle
                lead={assignments.length > 0 && (pending.length > 0 ? `Çözmeniz gereken ${pending.length} ödev var.` : 'Bekleyen ödeviniz yok, hepsini teslim ettiniz.')}
            >
                Ödevlerim
            </PageTitle>

            {assignments.length === 0 && <Empty>Henüz size verilmiş bir ödev yok. Öğretmeniniz ödev verdiğinde burada görünür.</Empty>}

            {pending.length > 0 && (
                <Section title="Bekleyenler">
                    <ul className="divide-y divide-border bg-surface-raised">
                        {pending.map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-6 px-4 py-5 sm:px-6">
                                <div className="min-w-0">
                                    <Link href={`/student/assignments/${a.id}`} className="row-name">{a.title}</Link>
                                    <div className="text-caption">{assignmentSummary(a)}</div>
                                </div>
                                <Button href={`/student/assignments/${a.id}`} className="shrink-0" aria-label={`${a.title} ödevini çöz`}>Çöz</Button>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}

            {completed.length > 0 && (
                <Section title="Teslim ettikleriniz">
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Ödev</th>
                                <th className="num">Sonuç</th>
                            </tr>
                        </thead>
                        <tbody>
                            {completed.map((a) => (
                                <tr key={a.id}>
                                    <td>
                                        <Link href={`/student/assignments/${a.id}`} className="row-name">{a.title}</Link>
                                        <div className="text-caption">{assignmentSummary(a)}</div>
                                    </td>
                                    <td className="num"><Score score={submissions.find((s) => s.assignment_id === a.id)?.score} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Section>
            )}
        </Page>
    );
}
