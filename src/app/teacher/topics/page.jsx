'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import { Button, ConfirmDialog, Empty, Field, LinkButton, Loading, Page, PageTitle } from '@/components/ui';

export default function TopicsPage() {
    const { profile } = useAuth();
    const [topics, setTopics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [newTopic, setNewTopic] = useState('');
    const [adding, setAdding] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [editingName, setEditingName] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(null);

    useEffect(() => {
        if (profile) fetchTopics();
    }, [profile]);

    const fetchTopics = async () => {
        setLoading(true);
        const { data } = await supabase
            .from('topics')
            .select('*')
            .eq('teacher_id', profile.id)
            .order('name');
        setTopics(data || []);
        setLoading(false);
    };

    const handleAdd = async (e) => {
        e.preventDefault();
        const trimmed = newTopic.trim();
        if (!trimmed) return;
        setAdding(true);

        const { error } = await supabase.from('topics').insert([{
            teacher_id: profile.id,
            name: trimmed,
        }]);

        if (error) {
            if (error.code === '23505') {
                alert('Bu konu zaten mevcut.');
            } else {
                alert('Hata: ' + error.message);
            }
        } else {
            setNewTopic('');
            fetchTopics();
        }
        setAdding(false);
    };

    const executeDelete = async () => {
        if (!confirmDelete) return;
        const topic = confirmDelete;
        setConfirmDelete(null);

        const { error } = await supabase.from('topics').delete().eq('id', topic.id);
        if (error) {
            alert('Silme hatası: ' + error.message);
        } else {
            fetchTopics();
        }
    };

    const handleEdit = async (id) => {
        const trimmed = editingName.trim();
        if (!trimmed) return;

        const { error } = await supabase
            .from('topics')
            .update({ name: trimmed })
            .eq('id', id);

        if (error) {
            if (error.code === '23505') {
                alert('Bu konu adı zaten mevcut.');
            } else {
                alert('Güncelleme hatası: ' + error.message);
            }
        } else {
            setEditingId(null);
            fetchTopics();
        }
    };

    return (
        <Page narrow>
            <PageTitle lead="Cevap anahtarı girerken soruları bu konulara bağlarsınız, sonuçlar da konu konu çıkar.">Konular</PageTitle>

            <form onSubmit={handleAdd} className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <Field label="Yeni konu" className="flex-1">
                    <input type="text" value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="Örn: Üslü sayılar" className="field" />
                </Field>
                <Button type="submit" disabled={adding || !newTopic.trim()}>{adding ? 'Ekleniyor…' : 'Konu ekle'}</Button>
            </form>

            {loading ? (
                <Loading />
            ) : topics.length === 0 ? (
                <Empty>Henüz konu eklemediniz.</Empty>
            ) : (
                <table className="tbl">
                    <thead>
                        <tr>
                            <th>{topics.length} konu</th>
                            <th className="act"><span className="sr-only">İşlemler</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {topics.map((topic) =>
                            editingId === topic.id ? (
                                <tr key={topic.id}>
                                    <td>
                                        <input
                                            type="text"
                                            value={editingName}
                                            onChange={(e) => setEditingName(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') handleEdit(topic.id);
                                                if (e.key === 'Escape') setEditingId(null);
                                            }}
                                            autoFocus
                                            aria-label="Konu adı"
                                            className="field"
                                        />
                                    </td>
                                    <td className="act">
                                        <span className="inline-flex gap-5">
                                            <LinkButton onClick={() => handleEdit(topic.id)}>Kaydet</LinkButton>
                                            <LinkButton onClick={() => setEditingId(null)}>Vazgeç</LinkButton>
                                        </span>
                                    </td>
                                </tr>
                            ) : (
                                <tr key={topic.id}>
                                    <td className="text-ink [overflow-wrap:anywhere]">{topic.name}</td>
                                    <td className="act">
                                        <span className="inline-flex gap-5">
                                            <LinkButton onClick={() => { setEditingId(topic.id); setEditingName(topic.name); }}>Düzenle</LinkButton>
                                            <LinkButton onClick={() => setConfirmDelete(topic)}>Sil</LinkButton>
                                        </span>
                                    </td>
                                </tr>
                            )
                        )}
                    </tbody>
                </table>
            )}

            {confirmDelete && (
                <ConfirmDialog title="Konuyu sil" confirmLabel="Konuyu sil" onConfirm={executeDelete} onClose={() => setConfirmDelete(null)}>
                    <p><strong className="text-ink">{confirmDelete.name}</strong> konusu silinecek.</p>
                </ConfirmDialog>
            )}
        </Page>
    );
}
