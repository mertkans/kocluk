'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';
import { errorTypeLabel, REVIEW_GAPS } from '@/lib/mistakes';
import MistakePhoto from '@/components/MistakePhoto';
import { Button, Checkbox, Choice, Empty, LinkButton, LoadError, Loading, Notice, Page, PageTitle, Panel } from '@/components/ui';

function Result({ correct, question: q, choice, onLesson }) {
    const [flagError, setFlagError] = useState(null);
    const toggle = async (e) => {
        const forLesson = e.target.checked;
        setFlagError(null);
        const res = await apiFetch(`/api/student/mistakes/${q.id}`, { method: 'PATCH', body: JSON.stringify({ for_lesson: forLesson }) }).catch(() => null);
        if (res?.ok) onLesson(forLesson);
        else setFlagError('İşaret kaydedilemedi. Tekrar deneyin.');
    };
    return (
        <div className="space-y-6">
            <Notice tone={correct ? 'success' : 'info'}>
                {correct && q.learned_at && 'Üç kez üst üste doğru çözdünüz, bu soru öğrenildi.'}
                {correct && !q.learned_at && `Doğru. Bu soruyu ${REVIEW_GAPS[q.streak]} gün sonra yeniden sorarız.`}
                {!correct && (
                    <>
                        {choice && `Yanlış, ${choice} işaretlediniz. `}
                        {q.correct_answer && `Doğru cevap ${q.correct_answer}. `}
                        Bu soruyu {REVIEW_GAPS[0]} gün sonra yeniden sorarız.
                    </>
                )}
            </Notice>
            <p>
                {q.subject}{q.topic && `, ${q.topic}`}. İlk yapamama nedeniniz: <span className="text-ink">{errorTypeLabel(q.error_type).toLocaleLowerCase('tr')}</span>.
            </p>
            {!correct && <Checkbox label="Derste çözelim" hint="Öğretmeniniz bu soruyu defterinizin en üstünde görür." checked={q.for_lesson} onChange={toggle} />}
            {flagError && <Notice>{flagError}</Notice>}
        </div>
    );
}

export default function ReviewPage() {
    const [queue, setQueue] = useState(null);
    const [index, setIndex] = useState(0);
    const [choice, setChoice] = useState('');
    const [result, setResult] = useState(null); // { correct, question }
    const [solvedCount, setSolvedCount] = useState(0);
    const [answeredCount, setAnsweredCount] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [loadError, setLoadError] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await apiFetch('/api/student/mistakes/review');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setQueue(data.questions);
            setLoadError(null);
        } catch (err) {
            setLoadError(err.message || 'Sorular yüklenemedi.');
        }
    }, []);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { load(); }, [load]);

    if (loadError) return <LoadError message={loadError} onRetry={load} />;
    if (!queue) return <Loading>Sorular yükleniyor…</Loading>;

    const back = { href: '/student/mistakes', label: 'Hata Defterim' };
    const question = queue[index];

    if (!question) {
        return (
            <Page narrow>
                <PageTitle back={back}>{answeredCount ? 'Bugünkü Tekrar Bitti' : 'Tekrar'}</PageTitle>
                <Empty action={<Button href="/student/mistakes">Deftere dön</Button>}>
                    {answeredCount ? `${answeredCount} sorudan ${solvedCount} tanesini çözdünüz.` : 'Bugün tekrar edeceğiniz soru yok.'}
                </Empty>
            </Page>
        );
    }

    const next = () => {
        setIndex(index + 1);
        setChoice('');
        setResult(null);
        setError(null);
        window.scrollTo(0, 0);
    };

    const answer = async (body) => {
        setBusy(true);
        setError(null);
        try {
            const res = await apiFetch(`/api/student/mistakes/${question.id}/review`, { method: 'POST', body: JSON.stringify(body) });
            const data = await res.json();
            // Başka bir sekmede çözülmüş ya da silinmiş: sıradakine geç
            if (res.status === 409 || res.status === 404) return next();
            if (!res.ok) throw new Error(data.error);
            setResult({ ...data, choice: body.choice });
            setAnsweredCount(answeredCount + 1);
            if (data.correct) setSolvedCount(solvedCount + 1);
        } catch (err) {
            setError(err.message || 'Cevabınız gönderilemedi. Tekrar deneyin.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Page narrow>
            <PageTitle back={back} lead={`${index + 1}. soru, toplam ${queue.length}`}>Tekrar</PageTitle>
            <Panel className="space-y-8">
                <MistakePhoto key={question.id} src={question.photo} alt="Tekrar edilecek soru" className="max-h-[65vh] min-h-24 w-full" />

                {result ? (
                    <>
                        <Result
                            correct={result.correct}
                            question={result.question}
                            choice={result.choice}
                            onLesson={(forLesson) => setResult({ ...result, question: { ...result.question, for_lesson: forLesson } })}
                        />
                        <Button onClick={next}>{index + 1 < queue.length ? 'Sıradaki soru' : 'Tekrarı bitir'}</Button>
                    </>
                ) : (
                    <div className="space-y-6">
                        {question.has_answer && (
                            <Choice
                                label="Cevabınız"
                                options={['A', 'B', 'C', 'D', 'E'].slice(0, question.option_count).map((letter) => ({ value: letter, label: letter }))}
                                value={choice}
                                onChange={setChoice}
                            />
                        )}
                        {error && <Notice>{error}</Notice>}
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                            {question.has_answer
                                ? <Button onClick={() => answer({ choice })} disabled={busy || !choice}>Kontrol et</Button>
                                : <Button onClick={() => answer({ solved: true })} disabled={busy}>Çözdüm</Button>}
                            <LinkButton onClick={() => answer({ solved: false })} disabled={busy}>Çözemedim</LinkButton>
                        </div>
                    </div>
                )}
            </Panel>
        </Page>
    );
}
