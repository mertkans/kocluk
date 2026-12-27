'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Choice, Dialog, DialogActions, LinkButton, Notice } from '@/components/ui';
import MistakePhoto from '@/components/MistakePhoto';
import { gradeLabel } from '@/lib/gradeLevel';
import { isInstalledIos } from '@/lib/install';
import { buildMistakePdf } from '@/lib/mistakePdf';

const LAYOUTS = [
    { value: 'columns', label: 'İki sütun', hint: 'Test kitabı gibi. En az kâğıdı bu düzen harcar. Geniş sorular iki sütuna yayılır.' },
    { value: 'space', label: 'Çözüm boşluklu', hint: 'Bir sayfaya en çok iki soru girer, çevresinde çözüm için yer kalır.' },
];

// student: { name, class_level }, photoPath: soru kimliğinden fotoğraf adresi
export default function MistakePdfDialog({ questions, student, photoPath, onClose }) {
    const answered = questions.filter((q) => q.correct_answer).length;
    const [layout, setLayout] = useState('columns');
    const [answerKey, setAnswerKey] = useState(answered > 0);
    const [progress, setProgress] = useState(null);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    // Elle düzeltilen genişlikler; fixing düzeltme ekranı açıkken bunun taslağıdır
    const [widths, setWidths] = useState({});
    const [fixing, setFixing] = useState(null);
    const [photos] = useState(() => new Map());
    const abortRef = useRef(null);
    useEffect(() => () => abortRef.current?.abort(), []);

    const build = async (nextWidths = widths) => {
        const controller = new AbortController();
        abortRef.current = controller;
        setError(null);
        setProgress(0);
        try {
            const pdf = await buildMistakePdf({
                questions,
                photoPath,
                studentName: student.name,
                grade: gradeLabel(student.class_level),
                layout,
                answerKey,
                widths: nextWidths,
                photos,
                signal: controller.signal,
                onProgress: (count) => { if (!controller.signal.aborted) setProgress(count); },
            });
            if (controller.signal.aborted) return;
            const day = new Date().toLocaleDateString('tr-TR').replaceAll('/', '.');
            const name = `Hata Defteri ${student.name} ${day}.pdf`.replace(/[\\/:*?"<>|]/g, ' ');
            const file = new File([pdf.blob], name, { type: 'application/pdf' });
            setResult({ ...pdf, file, shareable: !!navigator.canShare?.({ files: [file] }) });
        } catch (err) {
            if (controller.signal.aborted) return;
            // Kalan indirmeler sürmesin
            controller.abort();
            console.error(err);
            setError(err instanceof TypeError ? 'Bağlantı kurulamadı. Tekrar deneyin.' : err.message);
        } finally {
            if (abortRef.current === controller) setProgress(null);
        }
    };

    const download = () => {
        const url = URL.createObjectURL(result.file);
        const link = document.createElement('a');
        link.href = url;
        link.download = result.file.name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    };

    // Kullanıcı paylaşma penceresini kapatırsa hata sayılmaz
    const share = () => navigator.share({ files: [result.file] }).catch((err) => {
        if (err.name !== 'AbortError') setError('Paylaşma penceresi açılamadı. PDF\'i indirip gönderebilirsiniz.');
    });

    if (result && fixing) {
        const applyWidths = () => {
            const next = { ...widths, ...fixing };
            setWidths(next);
            setFixing(null);
            setResult(null);
            build(next);
        };
        return (
            <Dialog title="Geniş sorular" titleCase={false} wide onClose={onClose}>
                <p>Kitapta iki sütun genişliğinde basılmış soruları işaretleyin. Bunlar PDF&apos;te sayfanın enini kaplar.</p>
                <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {result.items.map(({ q, number, wide }) => (
                        <li key={q.id}>
                            <label className="block h-full cursor-pointer border border-border p-3 has-checked:border-ink">
                                <MistakePhoto src={q.photo} alt="" className="h-28 w-full" />
                                <span className="mt-2 flex items-start gap-2 text-caption text-ink">
                                    <input
                                        type="checkbox"
                                        checked={fixing[q.id] ?? wide}
                                        onChange={(e) => setFixing({ ...fixing, [q.id]: e.target.checked })}
                                        className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
                                    />
                                    {number}. {q.subject}
                                </span>
                            </label>
                        </li>
                    ))}
                </ul>
                <DialogActions>
                    <Button onClick={applyWidths} className="normal-case">PDF&apos;i yenile</Button>
                    <LinkButton onClick={() => setFixing(null)}>Vazgeç</LinkButton>
                </DialogActions>
            </Dialog>
        );
    }

    if (result) {
        // iPhone'da ana ekrandan açılan sitede indirme güvenilir değil; paylaşma penceresindeki "Dosyalar'a Kaydet" kullanılır
        const onlyShare = result.shareable && isInstalledIos();
        const wideNumbers = result.items.filter((item) => item.wide).map((item) => item.number);
        return (
            <Dialog title="PDF hazır" titleCase={false} onClose={onClose}>
                <p className="text-ink">{result.items.length} soru, {result.pages} sayfa.</p>
                {result.missing > 0 && <p className="mt-2">{result.missing} sorunun fotoğrafı bulunamadığı için PDF&apos;e eklenmedi.</p>}
                <p className="mt-2">
                    {wideNumbers.length > 0
                        ? `Geniş sayılan ${wideNumbers.length > 1 ? 'sorular' : 'soru'}: ${wideNumbers.join(', ')}. `
                        : 'Bütün sorular tek sütunluk sayıldı. '}
                    <LinkButton onClick={() => setFixing({})}>Genişlikleri düzelt</LinkButton>
                </p>
                {error && <div className="mt-4"><Notice>{error}</Notice></div>}
                <DialogActions>
                    <Button onClick={onlyShare ? share : download} className="normal-case">{onlyShare ? 'Kaydet veya paylaş' : <>PDF&apos;i indir</>}</Button>
                    {result.shareable && !onlyShare && <LinkButton onClick={share}>Paylaş</LinkButton>}
                    <LinkButton onClick={() => { setResult(null); setError(null); }}>Düzeni değiştir</LinkButton>
                </DialogActions>
            </Dialog>
        );
    }

    const busy = progress !== null;
    return (
        <Dialog title={`${questions.length} sorudan PDF`} titleCase={false} onClose={onClose}>
            <fieldset disabled={busy} className="space-y-6">
                <div>
                    <Choice label="Sayfa düzeni" options={LAYOUTS} value={layout} onChange={setLayout} />
                    <p className="mt-1.5 text-caption text-muted">{LAYOUTS.find((l) => l.value === layout).hint}</p>
                </div>
                {answered > 0 ? (
                    <Checkbox
                        label="Cevap anahtarı ekle"
                        hint={`Ayrı bir sayfada, en sonda.${answered < questions.length ? ` ${questions.length - answered} sorunun cevabı girilmemiş.` : ''}`}
                        checked={answerKey}
                        disabled={busy}
                        onChange={(e) => setAnswerKey(e.target.checked)}
                    />
                ) : (
                    <p className="text-caption text-muted">Bu soruların doğru cevabı girilmediği için cevap anahtarı eklenemiyor.</p>
                )}
            </fieldset>
            {error && <div className="mt-6"><Notice>{error}</Notice></div>}
            <DialogActions>
                <Button onClick={() => build()} disabled={busy}>{busy ? 'Hazırlanıyor…' : 'Hazırla'}</Button>
                <LinkButton onClick={onClose}>Vazgeç</LinkButton>
                {busy && <span role="status" className="text-caption">{progress} / {questions.length} fotoğraf</span>}
            </DialogActions>
        </Dialog>
    );
}
