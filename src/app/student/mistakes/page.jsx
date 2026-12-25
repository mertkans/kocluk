'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { apiFetch } from '@/lib/apiFetch';
import { subjectsFor } from '@/lib/mistakes';
import { dayLabel, FilteredQuestions, QuestionDialog, SubjectTable, TagFields, tagsOf } from '@/components/mistakes';
import { Button, Checkbox, DialogActions, Empty, LinkButton, LoadError, Loading, Notice, Page, PageTitle, Section } from '@/components/ui';

function OwnQuestionDialog({ question, questions, subjects, onChange, onDelete, onClose }) {
    const [mode, setMode] = useState('view');
    const [tags, setTags] = useState(() => tagsOf(question));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const send = async (method, body, after) => {
        setBusy(true);
        setError(null);
        try {
            const res = await apiFetch(`/api/student/mistakes/${question.id}`, { method, ...(body && { body: JSON.stringify(body) }) });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            after(data);
        } catch (err) {
            setError(err.message || 'Bağlantı kurulamadı. Tekrar deneyin.');
        } finally {
            setBusy(false);
        }
    };

    const save = (e) => {
        e.preventDefault();
        send('PATCH', tags, (data) => { onChange(data.question); setMode('view'); });
    };

    return (
        <QuestionDialog question={question} onClose={onClose} locked={busy}>
            <div className="mt-6 space-y-6">
                {error && <Notice>{error}</Notice>}
                {mode === 'view' && (
                    <>
                        <Checkbox
                            label="Derste çözelim"
                            hint="Öğretmeniniz bu soruyu defterinizin en üstünde görür."
                            checked={question.for_lesson}
                            disabled={busy}
                            onChange={(e) => send('PATCH', { for_lesson: e.target.checked }, (data) => onChange(data.question))}
                        />
                        <div className="flex flex-wrap gap-x-6 gap-y-3">
                            <LinkButton onClick={() => { setTags(tagsOf(question)); setMode('edit'); }} disabled={busy}>Etiketleri düzenle</LinkButton>
                            <LinkButton onClick={() => setMode('delete')} disabled={busy}>Soruyu sil</LinkButton>
                        </div>
                    </>
                )}
                {mode === 'edit' && (
                    <form onSubmit={save}>
                        <TagFields tags={tags} onChange={setTags} subjects={subjects} optionCount={question.option_count} previous={questions} />
                        <DialogActions>
                            <Button type="submit" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</Button>
                            <LinkButton onClick={() => setMode('view')} disabled={busy}>Vazgeç</LinkButton>
                        </DialogActions>
                    </form>
                )}
                {mode === 'delete' && (
                    <div>
                        <p className="text-ink">Soru ve fotoğrafı silinsin mi? Bu işlem geri alınamaz.</p>
                        <DialogActions>
                            <Button onClick={() => send('DELETE', null, () => onDelete(question.id))} disabled={busy}>{busy ? 'Siliniyor…' : 'Soruyu sil'}</Button>
                            <LinkButton onClick={() => setMode('view')} disabled={busy}>Vazgeç</LinkButton>
                        </DialogActions>
                    </div>
                )}
            </div>
        </QuestionDialog>
    );
}

export default function MistakesPage() {
    const { profile } = useAuth();
    const [questions, setQuestions] = useState(null);
    const [error, setError] = useState(null);
    const [openId, setOpenId] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await apiFetch('/api/student/mistakes');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setQuestions(data.questions);
            setError(null);
        } catch (err) {
            setError(err.message || 'Defteriniz yüklenemedi.');
        }
    }, []);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { load(); }, [load]);

    if (error) return <LoadError message={error} onRetry={load} />;
    if (!questions) return <Loading>Defteriniz yükleniyor…</Loading>;

    const addButton = <Button href="/student/mistakes/new">Soru ekle</Button>;
    if (questions.length === 0) {
        return (
            <Page narrow>
                <PageTitle>Hata Defterim</PageTitle>
                <Empty action={addButton}>
                    Çözdüğünüz testlerde yapamadığınız soruların fotoğrafını buraya ekleyin. Her soruyu 3, 10 ve 30 gün sonra yeniden sorarız. Üç kez üst üste doğru çözdüğünüz soru öğrenilmiş sayılır.
                </Empty>
            </Page>
        );
    }

    const due = questions.filter((q) => q.due).length;
    const active = questions.filter((q) => !q.learned_at);
    const next = active.map((q) => q.next_review).sort()[0];
    const open = questions.find((q) => q.id === openId);

    return (
        <Page>
            <PageTitle
                lead={`${active.length} soru tekrarda, ${questions.length - active.length} soru öğrenildi.`}
                actions={addButton}
            >
                Hata Defterim
            </PageTitle>

            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 bg-cream px-6 py-6 sm:px-10">
                {due > 0 ? (
                    <>
                        <div>
                            <h2 className="text-title">Bugün {due} sorunuz var</h2>
                            <p>Soruyu yeniden çözün, sonra cevabınızı işaretleyin.</p>
                        </div>
                        <Button href="/student/mistakes/review">Tekrara başla</Button>
                    </>
                ) : (
                    <p className="text-ink">{next ? `Bugün tekrar yok. Sıradaki tekrar ${dayLabel(next)}.` : 'Bütün sorularınızı öğrendiniz, bekleyen tekrar yok.'}</p>
                )}
            </div>

            <Section title="Sorularım">
                <FilteredQuestions
                    questions={questions}
                    onOpen={(q) => setOpenId(q.id)}
                    pdf={{ student: profile, photoPath: (id) => `/api/student/mistakes/${id}/photo` }}
                />
            </Section>

            <Section title="Derslere göre">
                <SubjectTable questions={questions} />
            </Section>

            {open && (
                <OwnQuestionDialog
                    question={open}
                    questions={questions}
                    subjects={subjectsFor(profile.class_level)}
                    onChange={(changed) => setQuestions(questions.map((q) => (q.id === changed.id ? changed : q)))}
                    onDelete={(id) => { setOpenId(null); setQuestions(questions.filter((q) => q.id !== id)); }}
                    onClose={() => setOpenId(null)}
                />
            )}
        </Page>
    );
}
