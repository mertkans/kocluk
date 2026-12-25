'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';
import { gradeLabel } from '@/lib/gradeLevel';
import { MAX_PDF_QUESTIONS } from '@/lib/mistakes';
import MistakePdfDialog from '@/components/MistakePdfDialog';
import { ErrorTypeTable, FilteredQuestions, QuestionDialog, QuestionGrid, SubjectTable } from '@/components/mistakes';
import { Checkbox, Empty, Figures, LinkButton, LoadError, Loading, Notice, Page, PageTitle, Section } from '@/components/ui';

export default function StudentNotebookPage() {
    const { id } = useParams();
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [openId, setOpenId] = useState(null);
    const [pdfOpen, setPdfOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [flagError, setFlagError] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await apiFetch(`/api/teacher/mistakes/${id}`);
            const body = await res.json();
            if (!res.ok) throw new Error(body.error);
            setData(body);
            setError(null);
        } catch (err) {
            setError(err.message || 'Defter yüklenemedi.');
        }
    }, [id]);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { load(); }, [load]);

    if (error) return <LoadError message={error} onRetry={load} />;
    if (!data) return <Loading>Defter yükleniyor…</Loading>;

    const { student, questions } = data;
    const forLesson = questions.filter((q) => q.for_lesson);
    const unsolved = questions.filter((q) => !q.learned_at && q.last_correct === false && !q.for_lesson);
    const lessonPhotos = forLesson.filter((q) => q.photo).slice(0, MAX_PDF_QUESTIONS);
    const pdf = { student, photoPath: (questionId) => `/api/teacher/mistakes/${id}/photo/${questionId}` };
    const open = questions.find((q) => q.id === openId);
    const openQuestion = (q) => { setFlagError(null); setOpenId(q.id); };

    const setForLesson = async (value) => {
        setBusy(true);
        setFlagError(null);
        try {
            const res = await apiFetch(`/api/teacher/mistakes/${id}`, { method: 'PATCH', body: JSON.stringify({ questionId: openId, for_lesson: value }) });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error);
            setData({ ...data, questions: questions.map((q) => (q.id === body.question.id ? body.question : q)) });
        } catch (err) {
            setFlagError(err.message || 'İşaret kaydedilemedi. Tekrar deneyin.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Page>
            <PageTitle
                titleCase={false}
                back={{ href: '/teacher/mistakes', label: 'Hata Defteri' }}
                lead={gradeLabel(student.class_level)}
            >
                {student.name}
            </PageTitle>

            {questions.length === 0 ? (
                <Empty>{student.name} henüz soru eklemedi.</Empty>
            ) : (
                <>
                    <Figures
                        items={[
                            { label: 'Tekrarda', value: questions.filter((q) => !q.learned_at).length },
                            { label: 'Öğrenilen', value: questions.filter((q) => q.learned_at).length },
                            { label: 'Bekleyen tekrar', value: questions.filter((q) => q.due).length },
                            { label: 'Son tekrarda çözülemeyen', value: questions.filter((q) => !q.learned_at && q.last_correct === false).length },
                        ]}
                    />
                    {forLesson.length > 0 && (
                        <Section title="Derste çözülecekler" aside={lessonPhotos.length > 0 && <LinkButton onClick={() => setPdfOpen(true)}>Bu sorulardan PDF hazırla</LinkButton>}><QuestionGrid questions={forLesson} onOpen={openQuestion} /></Section>
                    )}
                    {unsolved.length > 0 && (
                        <Section title="Hâlâ çözülemeyenler"><QuestionGrid questions={unsolved} onOpen={openQuestion} /></Section>
                    )}
                    <div className="grid items-start gap-10 lg:grid-cols-2">
                        <Section title="Hata türleri"><ErrorTypeTable questions={questions} /></Section>
                        <Section title="Derslere göre"><SubjectTable questions={questions} /></Section>
                    </div>
                    <Section title="Bütün sorular"><FilteredQuestions questions={questions} onOpen={openQuestion} pdf={pdf} /></Section>
                </>
            )}

            {pdfOpen && <MistakePdfDialog {...pdf} questions={lessonPhotos} onClose={() => setPdfOpen(false)} />}
            {open && (
                <QuestionDialog question={open} onClose={() => setOpenId(null)} locked={busy}>
                    <div className="mt-6 space-y-4">
                        <Checkbox
                            label="Derste çözelim"
                            hint="Derste çözdükten sonra işareti kaldırın."
                            checked={open.for_lesson}
                            disabled={busy}
                            onChange={(e) => setForLesson(e.target.checked)}
                        />
                        {flagError && <Notice>{flagError}</Notice>}
                    </div>
                </QuestionDialog>
            )}
        </Page>
    );
}
