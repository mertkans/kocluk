'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { apiFetch } from '@/lib/apiFetch';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { Button, ConfirmDialog, Empty, Field, GradeField, LinkButton, Loading, Notice, Page, PageTitle, Panel } from '@/components/ui';
import { gradeLabel } from '@/lib/gradeLevel';

export default function TeacherStudentsPage() {
    const { profile } = useAuth();
    const [students, setStudents] = useState([]);
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [formData, setFormData] = useState({ name: '', email: '', phone: '', classId: '', gradeLevel: '', defaultLessonPrice: '' });
    const [formLoading, setFormLoading] = useState(false);
    const [formError, setFormError] = useState('');
    const [createdStudent, setCreatedStudent] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(null);

    useEffect(() => {
        if (profile) {
            fetchStudents();
            fetchClasses();
        }
    }, [profile]);

    const fetchStudents = async () => {
        setLoading(true);
        // users ile classes arasında iki bağ var (sınıfın öğretmeni, öğrencinin sınıfı), hangisi olduğu belirtilmeli
        const { data, error } = await supabase
            .from('users')
            .select('*, classes!users_class_id_fkey(name)')
            .eq('role', 'student')
            .eq('created_by', profile.id)
            .order('created_at', { ascending: false });
        if (error) console.error('Öğrenciler okunamadı:', error);
        setStudents(data || []);
        setLoading(false);
    };

    const fetchClasses = async () => {
        const { data, error } = await supabase
            .from('classes')
            .select('id, name')
            .eq('teacher_id', profile.id)
            .order('name');
        if (!error) setClasses(data || []);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');
        setFormLoading(true);
        setCreatedStudent(null);

        if (!formData.classId) {
            setFormError('Lütfen bir sınıf seçin.');
            setFormLoading(false);
            return;
        }

        try {
            const res = await apiFetch('/api/students/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });
            const data = await res.json();

            if (data.success) {
                setCreatedStudent(data.student);
                setFormData({ name: '', email: '', phone: '', classId: '', gradeLevel: '', defaultLessonPrice: '' });
                fetchStudents();
            } else {
                setFormError(data.error);
            }
        } catch {
            setFormError('Bir hata oluştu.');
        }
        setFormLoading(false);
    };

    const executeDelete = async () => {
        if (!confirmDelete) return;
        const student = confirmDelete;
        setConfirmDelete(null);
        setDeleting(student.id);

        try {
            const res = await apiFetch('/api/admin/delete-user', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: student.id }),
            });
            const data = await res.json();

            if (data.success) {
                setStudents((prev) => prev.filter((s) => s.id !== student.id));
            } else {
                alert('Silme hatası: ' + (data.error || 'Bilinmeyen hata'));
            }
        } catch {
            alert('Bir hata oluştu.');
        }
        setDeleting(null);
    };

    return (
        <Page>
            <PageTitle
                actions={!showForm && <Button onClick={() => { setShowForm(true); setCreatedStudent(null); setFormError(''); }}>Öğrenci ekle</Button>}
            >
                Öğrenciler
            </PageTitle>

            {showForm && (
                <Panel className="max-w-[842px]">
                    <h2 className="mb-6 text-title capitalize">Yeni öğrenci</h2>

                    {formError && <div className="mb-6"><Notice>{formError}</Notice></div>}

                    {createdStudent && (
                        <div className="mb-8">
                            <Notice tone="success">
                                <p>{createdStudent.name} eklendi. Giriş bilgilerini öğrenciye iletin:</p>
                                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ink">
                                    <dt className="text-body">E-posta</dt>
                                    <dd className="[overflow-wrap:anywhere]">{createdStudent.email}</dd>
                                    <dt className="text-body">Şifre</dt>
                                    <dd className="font-mono font-bold">{createdStudent.password}</dd>
                                </dl>
                                <p className="mt-3 text-caption">Bu şifre bir daha gösterilmez, şimdi not alın. Unutulursa öğrencinin sayfasından yeni şifre verebilirsiniz.</p>
                            </Notice>
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field label="Ad soyad" className="sm:col-span-2">
                                <input type="text" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="field" />
                            </Field>
                            <Field label="E-posta">
                                <input type="email" required value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="field" />
                            </Field>
                            <Field label="Telefon" optional>
                                <input type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} placeholder="05XX XXX XX XX" className="field" />
                            </Field>
                            <GradeField value={formData.gradeLevel} onChange={(gradeLevel) => setFormData({ ...formData, gradeLevel })} />
                            {classes.length === 0 ? (
                                <div>
                                    <span className="mb-1.5 block text-ink">Sınıf</span>
                                    <p>Önce <LinkButton href="/teacher/classes">bir sınıf oluşturun</LinkButton>.</p>
                                </div>
                            ) : (
                                <Field label="Sınıf">
                                    <select required value={formData.classId} onChange={(e) => setFormData({ ...formData, classId: e.target.value })} className="field">
                                        <option value="">Sınıf seçin</option>
                                        {classes.map(c => (
                                            <option key={c.id} value={c.id}>{c.name}</option>
                                        ))}
                                    </select>
                                </Field>
                            )}
                            <Field label="Ders ücreti (₺)" optional hint="Ajandaya ders eklerken kendiliğinden yazılır.">
                                <input type="number" min="0" step="1" value={formData.defaultLessonPrice} onChange={(e) => setFormData({ ...formData, defaultLessonPrice: e.target.value })} className="field" />
                            </Field>
                        </div>
                        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                            <Button type="submit" disabled={formLoading || classes.length === 0}>{formLoading ? 'Kaydediliyor…' : 'Öğrenciyi kaydet'}</Button>
                            <LinkButton onClick={() => { setShowForm(false); setCreatedStudent(null); setFormError(''); }}>{createdStudent ? 'Kapat' : 'Vazgeç'}</LinkButton>
                        </div>
                    </form>
                </Panel>
            )}

            {loading ? (
                <Loading />
            ) : students.length === 0 ? (
                <Empty>Henüz öğrenci eklemediniz.</Empty>
            ) : (
                <table className="tbl">
                    <thead>
                        <tr>
                            <th>Öğrenci</th>
                            <th className="hidden sm:table-cell">Sınıf</th>
                            <th className="hidden lg:table-cell">E-posta</th>
                            <th className="hidden md:table-cell">Telefon</th>
                            <th className="act"><span className="sr-only">İşlemler</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {students.map((s) => (
                            <tr key={s.id}>
                                <td>
                                    <Link href={`/teacher/students/${s.id}`} className="row-name">{s.name}</Link>
                                    <div className="text-caption [overflow-wrap:anywhere] lg:hidden">
                                        <span className="sm:hidden">{[s.classes?.name, gradeLabel(s.class_level) || 'seviye girilmemiş'].filter(Boolean).join(', ')}, </span>{s.email}
                                    </div>
                                </td>
                                <td className="hidden sm:table-cell">
                                    {s.classes?.name || 'Sınıfsız'}
                                    <div className="text-caption">{gradeLabel(s.class_level) || 'Seviye girilmemiş'}</div>
                                </td>
                                <td className="hidden [overflow-wrap:anywhere] lg:table-cell">{s.email}</td>
                                <td className="hidden whitespace-nowrap md:table-cell">{s.phone}</td>
                                <td className="act">
                                    <LinkButton onClick={() => setConfirmDelete(s)} disabled={deleting === s.id}>{deleting === s.id ? 'Siliniyor…' : 'Sil'}</LinkButton>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}

            {confirmDelete && (
                <ConfirmDialog title="Öğrenciyi sil" confirmLabel="Öğrenciyi sil" onConfirm={executeDelete} onClose={() => setConfirmDelete(null)}>
                    <p><strong className="text-ink">{confirmDelete.name}</strong> ve bütün ödev teslimleri silinecek.</p>
                    <p>Bu işlem geri alınamaz.</p>
                </ConfirmDialog>
            )}
        </Page>
    );
}
