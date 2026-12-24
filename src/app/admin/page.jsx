'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';
import { supabase } from '@/lib/supabaseClient';
import { assignmentSummary, Empty, Figures, LinkButton, Loading, Page, PageTitle, Section } from '@/components/ui';
import { gradeLabel } from '@/lib/gradeLevel';

export default function AdminPage() {
    const [teachers, setTeachers] = useState([]);
    const [students, setStudents] = useState([]);
    const [assignments, setAssignments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [deleteLoading, setDeleteLoading] = useState(null);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        const [teacherRes, studentRes, assignmentRes] = await Promise.all([
            supabase.from('users').select('*').eq('role', 'teacher').order('created_at', { ascending: false }),
            supabase.from('users').select('*').eq('role', 'student').order('created_at', { ascending: false }),
            supabase.from('assignments').select('*, users!assignments_teacher_id_fkey(name)').order('created_at', { ascending: false }),
        ]);
        setTeachers(teacherRes.data || []);
        setStudents(studentRes.data || []);
        setAssignments(assignmentRes.data || []);
        setLoading(false);
    };

    const handleDelete = async (userId, userName) => {
        if (!confirm(`"${userName}" kullanıcısını silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`)) return;
        setDeleteLoading(userId);
        try {
            const res = await apiFetch('/api/admin/delete-user', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId }),
            });
            const data = await res.json();
            if (data.success) {
                fetchData();
            } else {
                alert('Silme hatası: ' + data.error);
            }
        } catch {
            alert('Bir hata oluştu.');
        }
        setDeleteLoading(null);
    };

    if (loading) return <Loading />;

    return (
        <Page>
            <PageTitle>Yönetim</PageTitle>

            <Figures
                items={[
                    { label: 'Öğretmen', value: teachers.length },
                    { label: 'Öğrenci', value: students.length },
                    { label: 'Ödev', value: assignments.length },
                ]}
            />

            <Section title="Öğretmenler">
                {teachers.length === 0 ? <Empty>Henüz kayıtlı öğretmen yok.</Empty> : (
                    <UserTable users={teachers} onDelete={handleDelete} deletingId={deleteLoading} />
                )}
            </Section>

            <Section title="Öğrenciler">
                {students.length === 0 ? <Empty>Henüz kayıtlı öğrenci yok.</Empty> : (
                    <UserTable users={students} withClass onDelete={handleDelete} deletingId={deleteLoading} />
                )}
            </Section>

            <Section title="Tüm ödevler">
                {assignments.length === 0 ? <Empty>Henüz oluşturulmuş ödev yok.</Empty> : (
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Ödev</th>
                                <th className="hidden sm:table-cell">İçerik</th>
                                <th>Öğretmen</th>
                            </tr>
                        </thead>
                        <tbody>
                            {assignments.map((a) => (
                                <tr key={a.id}>
                                    <td>
                                        <span className="row-name">{a.title}</span>
                                        <div className="text-caption sm:hidden">{assignmentSummary(a)}</div>
                                    </td>
                                    <td className="hidden sm:table-cell">{assignmentSummary(a)}</td>
                                    <td>{a.users?.name || 'Bilinmiyor'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Section>
        </Page>
    );
}

function UserTable({ users, withClass = false, onDelete, deletingId }) {
    return (
        <table className="tbl">
            <thead>
                <tr>
                    <th>Ad soyad</th>
                    <th className="hidden sm:table-cell">E-posta</th>
                    {withClass && <th className="hidden sm:table-cell">Sınıf seviyesi</th>}
                    <th className="act"><span className="sr-only">İşlemler</span></th>
                </tr>
            </thead>
            <tbody>
                {users.map((u) => (
                    <tr key={u.id}>
                        <td>
                            <span className="row-name">{u.name}</span>
                            <div className="text-caption [overflow-wrap:anywhere] sm:hidden">
                                {withClass && `${gradeLabel(u.class_level) || 'Seviye girilmemiş'}, `}{u.email}
                            </div>
                        </td>
                        <td className="hidden [overflow-wrap:anywhere] sm:table-cell">{u.email}</td>
                        {withClass && <td className="hidden sm:table-cell">{gradeLabel(u.class_level) || 'Girilmemiş'}</td>}
                        <td className="act">
                            <LinkButton onClick={() => onDelete(u.id, u.name)} disabled={deletingId === u.id}>
                                {deletingId === u.id ? 'Siliniyor…' : 'Sil'}
                            </LinkButton>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
