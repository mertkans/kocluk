'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { apiFetch } from '@/lib/apiFetch';
import { mistakeOptionCount, subjectsFor } from '@/lib/mistakes';
import { EMPTY_TAGS, TagFields } from '@/components/mistakes';
import PhotoEditor from '@/components/PhotoEditor';
import { Button, LinkButton, Notice, Page, PageTitle, Section } from '@/components/ui';

function PhotoPicker({ onFile }) {
    const [dragging, setDragging] = useState(false);
    const input = (props) => (
        <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => { if (e.target.files[0]) onFile(e.target.files[0]); e.target.value = ''; }}
            {...props}
        />
    );
    const box = 'block cursor-pointer px-5 py-8 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink';
    return (
        <div className="space-y-4">
            {/* Kamera yalnız dokunmatik cihazda ayrı seçenek; bilgisayarda aynı dosya penceresini açardı */}
            <label className={`${box} hidden rounded-button bg-brand text-center font-display text-label font-semibold text-on-brand pointer-coarse:block`}>
                {input({ capture: 'environment' })}
                Fotoğraf Çek
            </label>
            <label
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); }}
                className={`${box} border border-dashed border-subtle hover:bg-cream ${dragging ? 'bg-cream' : ''}`}
            >
                {input()}
                <span className="block text-ink pointer-coarse:hidden">Fotoğrafı buraya sürükleyin ya da <span className="link">bilgisayarınızdan seçin</span></span>
                <span className="hidden text-center text-ink pointer-coarse:block"><span className="link">Galeriden seçin</span></span>
            </label>
        </div>
    );
}

export default function NewMistakePage() {
    const { profile } = useAuth();
    const [file, setFile] = useState(null);
    const [photo, setPhoto] = useState(null); // { blob, url }
    const [tags, setTags] = useState(EMPTY_TAGS);
    const [previous, setPrevious] = useState([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [savedCount, setSavedCount] = useState(0);
    const topRef = useRef(null);

    // Son seçilen ders ve kaynak dolu gelir; yüklenemezse öğrenci elle seçer
    useEffect(() => {
        let cancelled = false;
        apiFetch('/api/student/mistakes')
            .then((res) => (res.ok ? res.json() : { questions: [] }))
            .then(({ questions }) => {
                if (cancelled || !questions.length) return;
                setPrevious(questions);
                setTags((old) => ({ ...old, subject: old.subject || questions[0].subject, source: old.source || questions[0].source || '' }));
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, []);

    useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
    // Her adımda sayfanın başı görünsün
    useEffect(() => { topRef.current?.scrollIntoView({ block: 'start' }); }, [file, photo]);

    const pick = (picked) => { setError(null); setPhoto(null); setFile(picked); };
    const reset = () => { setPhoto(null); setFile(null); };

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        try {
            const form = new FormData();
            form.append('photo', photo.blob, 'soru');
            for (const [key, value] of Object.entries(tags)) form.append(key, value);
            const res = await apiFetch('/api/student/mistakes', { method: 'POST', body: form });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setPrevious([data.question, ...previous]);
            setTags({ ...EMPTY_TAGS, subject: tags.subject, source: tags.source });
            setSavedCount(savedCount + 1);
            reset();
        } catch (err) {
            setError(err.message || 'Soru kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div ref={topRef} className="scroll-mt-4">
            <Page narrow>
                <PageTitle back={{ href: '/student/mistakes', label: 'Hata Defterim' }}>Soru Ekle</PageTitle>

                {!file && savedCount > 0 && (
                    <Notice tone="success">Soru deftere eklendi, 3 gün sonra yeniden sorulacak. Sıradaki sorunun fotoğrafını ekleyebilir ya da <LinkButton href="/student/mistakes">defterinize dönebilirsiniz</LinkButton>.</Notice>
                )}
                {!file && (
                    <Section title="Sorunun fotoğrafı">
                        <PhotoPicker onFile={pick} />
                    </Section>
                )}
                {file && !photo && (
                    <PhotoEditor key={`${file.name}-${file.lastModified}-${file.size}`} file={file} onCancel={reset} onDone={(blob) => setPhoto({ blob, url: URL.createObjectURL(blob) })} />
                )}
                {photo && (
                    <form onSubmit={save} className="space-y-6 bg-surface-raised p-6 sm:p-10">
                        <div>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.url} alt="Deftere eklenecek soru" className="max-h-[40vh] w-full border border-border object-contain" />
                            <div className="mt-2"><LinkButton onClick={reset} disabled={saving}>Fotoğrafı değiştir</LinkButton></div>
                        </div>
                        <TagFields tags={tags} onChange={setTags} subjects={subjectsFor(profile.class_level)} optionCount={mistakeOptionCount(profile.class_level)} previous={previous} />
                        {error && <Notice>{error}</Notice>}
                        <Button type="submit" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Deftere ekle'}</Button>
                    </form>
                )}
            </Page>
        </div>
    );
}
