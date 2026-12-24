'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { assignmentSummary, Button, ConfirmDialog, Empty, LinkButton, Loading, Page, PageTitle, scoreColor } from '@/components/ui';

export default function AssignmentsListPage() {
    const { profile } = useAuth();
    const [assignments, setAssignments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [deleting, setDeleting] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);

    useEffect(() => {
        if (profile) fetchAssignments();
    }, [profile]);

    const fetchAssignments = async () => {
        setLoading(true);
        const { data } = await supabase
            .from('assignments')
            .select('*, assignment_students(student_id), submissions(id, score)')
            .eq('teacher_id', profile.id)
            .order('created_at', { ascending: false });
        setAssignments(data || []);
        setLoading(false);
    };

    const openDeleteConfirm = (e, assignment) => {
        e.preventDefault();
        e.stopPropagation();
        setConfirmDelete(assignment);
    };

    const executeDelete = async () => {
        if (!confirmDelete) return;
        const assignment = confirmDelete;
        setConfirmDelete(null);
        setDeleting(assignment.id);

        const { error } = await supabase
            .from('assignments')
            .delete()
            .eq('id', assignment.id);

        if (error) {
            console.error('Silme hatası:', error);
            alert('Silme hatası: ' + error.message);
        } else {
            setAssignments((prev) => prev.filter((a) => a.id !== assignment.id));
        }
        setDeleting(null);
    };

    if (loading) return <Loading />;

    return (
        <Page>
            <PageTitle actions={<Button href="/teacher/assignments/new">Yeni ödev</Button>}>Ödevler</PageTitle>

            {assignments.length === 0 ? (
                <Empty action={<LinkButton href="/teacher/assignments/new">İlk ödevinizi oluşturun</LinkButton>}>
                    Henüz ödev oluşturmadınız.
                </Empty>
            ) : (
                <table className="tbl">
                    <thead>
                        <tr>
                            <th>Ödev</th>
                            <th className="hidden md:table-cell">Son teslim</th>
                            <th className="num">Teslim</th>
                            <th className="num hidden sm:table-cell">Ortalama</th>
                            <th className="act hidden md:table-cell"><span className="sr-only">İşlemler</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {assignments.map((a) => {
                            const assignedCount = a.assignment_students?.length || 0;
                            const submittedCount = a.submissions?.length || 0;
                            const avgScore = submittedCount > 0
                                ? Math.round(
                                    a.submissions.reduce((acc, s) => acc + (s.score?.percentage || 0), 0) / submittedCount
                                )
                                : null;
                            const isDeleting = deleting === a.id;
                            const isOver = a.due_date && new Date(a.due_date) < new Date();
                            const due = a.due_date
                                ? new Date(a.due_date).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
                                : 'Süre yok';
                            const actions = (
                                <span className="inline-flex gap-5">
                                    <LinkButton href={`/teacher/assignments/${a.id}/edit`}>Düzenle</LinkButton>
                                    <LinkButton onClick={(e) => openDeleteConfirm(e, a)} disabled={isDeleting}>
                                        {isDeleting ? 'Siliniyor…' : 'Sil'}
                                    </LinkButton>
                                </span>
                            );

                            return (
                                <tr key={a.id}>
                                    <td>
                                        <Link href={`/teacher/assignments/${a.id}`} className="row-name">{a.title}</Link>
                                        <div className="text-caption">{assignmentSummary(a)}</div>
                                        <div className="mt-1 text-caption md:hidden">
                                            <div className="mb-1">{a.due_date ? `${isOver ? 'Süresi doldu' : 'Son teslim'}: ${due}` : due}</div>
                                            {actions}
                                        </div>
                                    </td>
                                    <td className="hidden whitespace-nowrap md:table-cell">
                                        {due}
                                        {isOver && <div className="text-caption text-error-text">Süresi doldu</div>}
                                    </td>
                                    <td className="num"><span className="text-ink">{submittedCount}</span> / {assignedCount}</td>
                                    <td className={`num hidden sm:table-cell ${avgScore === null ? '' : scoreColor(avgScore)}`}>
                                        {avgScore === null ? 'Teslim yok' : `%${avgScore}`}
                                    </td>
                                    <td className="act hidden md:table-cell">{actions}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}

            {confirmDelete && (
                <ConfirmDialog title="Ödevi sil" confirmLabel="Ödevi sil" onConfirm={executeDelete} onClose={() => setConfirmDelete(null)}>
                    <p><strong className="text-ink">{confirmDelete.title}</strong> silinecek. Öğrenci atamaları ve gelen teslimler de silinir.</p>
                    <p>Bu işlem geri alınamaz.</p>
                </ConfirmDialog>
            )}
        </Page>
    );
}
