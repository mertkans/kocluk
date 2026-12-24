'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { Button, ConfirmDialog, Empty, Field, LinkButton, Loading, Notice, Page, PageTitle, Panel, scoreColor } from '@/components/ui';

export default function TeacherClassesPage() {
    const { profile } = useAuth();
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [className, setClassName] = useState('');
    const [formLoading, setFormLoading] = useState(false);
    const [formError, setFormError] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(null);

    useEffect(() => {
        if (profile) fetchClasses();
    }, [profile]);

    const fetchClasses = async () => {
        setLoading(true);

        // Sınıfları çek
        const { data: classData } = await supabase
            .from('classes')
            .select('*')
            .eq('teacher_id', profile.id)
            .order('created_at', { ascending: false });

        if (!classData || classData.length === 0) {
            setClasses([]);
            setLoading(false);
            return;
        }

        // Öğrencileri çek (sınıflara bağlı)
        const { data: students } = await supabase
            .from('users')
            .select('id, class_id')
            .eq('role', 'student')
            .eq('created_by', profile.id);

        // Submission'ları çek (istatistik için)
        const studentIds = (students || []).map(s => s.id);
        let submissions = [];
        if (studentIds.length > 0) {
            const { data: subData } = await supabase
                .from('submissions')
                .select('student_id, score')
                .in('student_id', studentIds);
            submissions = subData || [];
        }

        // Her sınıf için istatistik hesapla
        const enriched = classData.map(cls => {
            const classStudents = (students || []).filter(s => s.class_id === cls.id);
            const classStudentIds = classStudents.map(s => s.id);
            const classSubs = submissions.filter(sub => classStudentIds.includes(sub.student_id));

            let totalPercent = 0;
            let subCount = 0;
            for (const sub of classSubs) {
                if (sub.score?.percentage != null) {
                    totalPercent += sub.score.percentage;
                    subCount++;
                }
            }

            return {
                ...cls,
                studentCount: classStudents.length,
                avgPercent: subCount > 0 ? Math.round(totalPercent / subCount) : null,
                submissionCount: subCount,
            };
        });

        setClasses(enriched);
        setLoading(false);
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!className.trim()) return;
        setFormError('');
        setFormLoading(true);

        const { error } = await supabase
            .from('classes')
            .insert([{ teacher_id: profile.id, name: className.trim() }]);

        if (error) {
            if (error.message?.includes('duplicate') || error.code === '23505') {
                setFormError('Bu isimde bir sınıf zaten var.');
            } else {
                setFormError(error.message);
            }
        } else {
            setClassName('');
            setShowForm(false);
            fetchClasses();
        }
        setFormLoading(false);
    };

    const executeDelete = async () => {
        if (!confirmDelete) return;
        const cls = confirmDelete;
        setConfirmDelete(null);
        setDeleting(cls.id);

        // Sınıfa bağlı öğrencilerin class_id'sini null yap
        await supabase
            .from('users')
            .update({ class_id: null })
            .eq('class_id', cls.id);

        const { error } = await supabase
            .from('classes')
            .delete()
            .eq('id', cls.id);

        if (error) {
            alert('Silme hatası: ' + error.message);
        } else {
            fetchClasses();
        }
        setDeleting(null);
    };

    return (
        <Page>
            <PageTitle actions={!showForm && <Button onClick={() => { setShowForm(true); setFormError(''); }}>Sınıf ekle</Button>}>Sınıflar</PageTitle>

            {showForm && (
                <Panel className="max-w-[842px]">
                    <h2 className="mb-4 text-title capitalize">Yeni sınıf</h2>
                    {formError && <div className="mb-4"><Notice>{formError}</Notice></div>}
                    <form onSubmit={handleCreate}>
                        <Field label="Sınıf adı">
                            <input type="text" required autoFocus value={className} onChange={(e) => setClassName(e.target.value)} placeholder="Örn: 12-A" className="field" />
                        </Field>
                        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                            <Button type="submit" disabled={formLoading}>{formLoading ? 'Kaydediliyor…' : 'Sınıfı kaydet'}</Button>
                            <LinkButton onClick={() => { setShowForm(false); setFormError(''); }}>Vazgeç</LinkButton>
                        </div>
                    </form>
                </Panel>
            )}

            {loading ? (
                <Loading />
            ) : classes.length === 0 ? (
                <Empty>Henüz sınıf oluşturmadınız. Öğrenci eklemeden önce en az bir sınıf gerekir.</Empty>
            ) : (
                <table className="tbl">
                    <thead>
                        <tr>
                            <th>Sınıf</th>
                            <th className="num">Öğrenci</th>
                            <th className="num hidden sm:table-cell">Teslim</th>
                            <th className="num">Ortalama</th>
                            <th className="act"><span className="sr-only">İşlemler</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {classes.map((cls) => (
                            <tr key={cls.id}>
                                <td><Link href={`/teacher/classes/${cls.id}`} className="row-name">{cls.name}</Link></td>
                                <td className="num">{cls.studentCount}</td>
                                <td className="num hidden sm:table-cell">{cls.submissionCount}</td>
                                <td className={`num ${cls.avgPercent != null ? scoreColor(cls.avgPercent) : ''}`}>{cls.avgPercent != null ? `%${cls.avgPercent}` : 'Yok'}</td>
                                <td className="act">
                                    <LinkButton onClick={() => setConfirmDelete(cls)} disabled={deleting === cls.id}>{deleting === cls.id ? 'Siliniyor…' : 'Sil'}</LinkButton>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}

            {confirmDelete && (
                <ConfirmDialog title="Sınıfı sil" confirmLabel="Sınıfı sil" onConfirm={executeDelete} onClose={() => setConfirmDelete(null)}>
                    <p><strong className="text-ink">{confirmDelete.name}</strong> sınıfı silinecek. İçindeki öğrenciler silinmez, sınıfsız kalır.</p>
                </ConfirmDialog>
            )}
        </Page>
    );
}
