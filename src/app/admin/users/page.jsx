'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';
import { supabase } from '@/lib/supabaseClient';
import { Button, Choice, Empty, Field, LinkButton, Loading, Notice, Page, PageTitle, Panel } from '@/components/ui';

export default function AdminUsersPage() {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [deleteLoading, setDeleteLoading] = useState(null);
    const [filter, setFilter] = useState('all');
    const [showForm, setShowForm] = useState(false);
    const [formData, setFormData] = useState({ name: '', email: '', password: '' });
    const [formLoading, setFormLoading] = useState(false);
    const [formError, setFormError] = useState('');
    const [formSuccess, setFormSuccess] = useState('');

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        setLoading(true);
        const { data } = await supabase.from('users').select('*').order('role').order('created_at', { ascending: false });
        setUsers(data || []);
        setLoading(false);
    };

    const handleDelete = async (userId, userName) => {
        if (!confirm(`"${userName}" kullanıcısını silmek istediğinize emin misiniz?`)) return;
        setDeleteLoading(userId);
        try {
            const res = await apiFetch('/api/admin/delete-user', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId }),
            });
            const data = await res.json();
            if (data.success) fetchUsers();
            else alert('Hata: ' + data.error);
        } catch { alert('Bir hata oluştu.'); }
        setDeleteLoading(null);
    };

    const handleAddTeacher = async (e) => {
        e.preventDefault();
        setFormError('');
        setFormSuccess('');
        setFormLoading(true);
        try {
            const res = await apiFetch('/api/admin/create-teacher', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });
            const data = await res.json();
            if (data.success) {
                setFormSuccess(`${data.teacher.name} öğretmen olarak eklendi.`);
                setFormData({ name: '', email: '', password: '' });
                fetchUsers();
            } else {
                setFormError(data.error);
            }
        } catch {
            setFormError('Bir hata oluştu.');
        }
        setFormLoading(false);
    };

    const roleLabels = { admin: 'Yönetici', teacher: 'Öğretmen', student: 'Öğrenci' };

    const filtered = filter === 'all' ? users : users.filter((u) => u.role === filter);

    if (loading) return <Loading />;

    return (
        <Page>
            <PageTitle
                actions={!showForm && <Button onClick={() => { setShowForm(true); setFormError(''); setFormSuccess(''); }}>Öğretmen ekle</Button>}
            >
                Kullanıcılar
            </PageTitle>

            {showForm && (
                <Panel className="max-w-[842px]">
                    <h2 className="mb-6 text-title capitalize">Yeni öğretmen</h2>
                    {formError && <div className="mb-6"><Notice>{formError}</Notice></div>}
                    {formSuccess && <div className="mb-6"><Notice tone="success">{formSuccess}</Notice></div>}

                    <form onSubmit={handleAddTeacher}>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field label="Ad soyad" className="sm:col-span-2">
                                <input type="text" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="field" />
                            </Field>
                            <Field label="E-posta">
                                <input type="email" required value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="field" />
                            </Field>
                            <Field label="Şifre" hint="En az 8 karakter">
                                <input type="text" required minLength={8} autoComplete="off" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} className="field" />
                            </Field>
                        </div>
                        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                            <Button type="submit" disabled={formLoading}>{formLoading ? 'Kaydediliyor…' : 'Öğretmeni kaydet'}</Button>
                            <LinkButton onClick={() => { setShowForm(false); setFormError(''); setFormSuccess(''); }}>{formSuccess ? 'Kapat' : 'Vazgeç'}</LinkButton>
                        </div>
                    </form>
                </Panel>
            )}

            <div>
                <div className="mb-6">
                    <Choice
                        label="Kullanıcı türü"
                        hideLabel
                        value={filter}
                        onChange={setFilter}
                        options={[
                            { value: 'all', label: `Tümü (${users.length})` },
                            { value: 'teacher', label: `Öğretmen (${users.filter(u => u.role === 'teacher').length})` },
                            { value: 'student', label: `Öğrenci (${users.filter(u => u.role === 'student').length})` },
                        ]}
                    />
                </div>

                {filtered.length === 0 ? (
                    <Empty>Bu türde kullanıcı yok.</Empty>
                ) : (
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Ad soyad</th>
                                <th className="hidden sm:table-cell">E-posta</th>
                                <th className="hidden sm:table-cell">Tür</th>
                                <th className="act"><span className="sr-only">İşlemler</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((u) => (
                                <tr key={u.id}>
                                    <td>
                                        <span className="row-name">{u.name}</span>
                                        <div className="text-caption [overflow-wrap:anywhere] sm:hidden">{roleLabels[u.role]}, {u.email}</div>
                                    </td>
                                    <td className="hidden [overflow-wrap:anywhere] sm:table-cell">{u.email}</td>
                                    <td className="hidden sm:table-cell">{roleLabels[u.role]}</td>
                                    <td className="act">
                                        {u.role !== 'admin' && (
                                            <LinkButton onClick={() => handleDelete(u.id, u.name)} disabled={deleteLoading === u.id}>
                                                {deleteLoading === u.id ? 'Siliniyor…' : 'Sil'}
                                            </LinkButton>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </Page>
    );
}
