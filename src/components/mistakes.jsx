'use client';

import { useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import MistakePdfDialog from '@/components/MistakePdfDialog';
import MistakePhoto from '@/components/MistakePhoto';
import { Button, Choice, Dialog, Empty, Field, LinkButton } from '@/components/ui';
import { ERROR_TYPES, errorTypeLabel, MAX_PDF_QUESTIONS, MAX_TAG_LENGTH, summarizeBySubject } from '@/lib/mistakes';

export const dayLabel = (iso) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });

export function reviewStatus(q) {
    if (q.learned_at) return 'Öğrenildi';
    if (q.due) return 'Tekrar günü geldi';
    return `Sıradaki tekrar: ${dayLabel(q.next_review)}`;
}

/* ---- Etiketler ---- */

export const EMPTY_TAGS = { subject: '', error_type: '', correct_answer: '', topic: '', source: '' };
export const tagsOf = (q) => Object.fromEntries(Object.keys(EMPTY_TAGS).map((key) => [key, q[key] || '']));

// previous: daha önce yazılan konu ve kaynakları önermek için öğrencinin soruları
export function TagFields({ tags, onChange, subjects, optionCount, previous = [] }) {
    const set = (key) => (value) => onChange({ ...tags, [key]: value });
    const known = (key, rows) => [...new Set(rows.map((q) => q[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
    const topics = known('topic', previous.filter((q) => q.subject === tags.subject));
    const sources = known('source', previous);
    const options = subjects.includes(tags.subject) || !tags.subject ? subjects : [tags.subject, ...subjects];

    return (
        <div className="space-y-6">
            <Field label="Ders">
                <select required value={tags.subject} onChange={(e) => set('subject')(e.target.value)} className="field">
                    <option value="">Ders seçin</option>
                    {options.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
            </Field>
            <div role="radiogroup" aria-label="Neden yapamadınız?">
                <span className="mb-1.5 block text-ink">Neden yapamadınız?</span>
                <div className="grid gap-px border border-subtle bg-subtle sm:grid-cols-2">
                    {ERROR_TYPES.map((type) => (
                        <label key={type.value} className="flex min-h-12 cursor-pointer items-center gap-3 bg-surface-raised px-4 py-2 text-ink hover:bg-cream has-checked:bg-cream">
                            <input type="radio" name="error_type" required value={type.value} checked={tags.error_type === type.value} onChange={() => set('error_type')(type.value)} className="h-5 w-5 shrink-0 accent-ink" />
                            {type.label}
                        </label>
                    ))}
                </div>
            </div>
            <div>
                <Choice
                    label="Doğru cevap (isteğe bağlı)"
                    options={['A', 'B', 'C', 'D', 'E'].slice(0, optionCount).map((letter) => ({ value: letter, label: letter }))}
                    value={tags.correct_answer}
                    onChange={(letter) => set('correct_answer')(tags.correct_answer === letter ? '' : letter)}
                />
                <p className="mt-1.5 text-caption text-muted">Girerseniz tekrarda cevabınızı biz kontrol ederiz.</p>
            </div>
            <Field label="Konu" optional>
                <input type="text" list="mistake-topics" maxLength={MAX_TAG_LENGTH} value={tags.topic} onChange={(e) => set('topic')(e.target.value)} className="field" />
                <datalist id="mistake-topics">{topics.map((t) => <option key={t} value={t} />)}</datalist>
            </Field>
            <Field label="Kaynak" optional hint="Kitap, deneme ya da test adı">
                <input type="text" list="mistake-sources" maxLength={MAX_TAG_LENGTH} value={tags.source} onChange={(e) => set('source')(e.target.value)} className="field" />
                <datalist id="mistake-sources">{sources.map((s) => <option key={s} value={s} />)}</datalist>
            </Field>
        </div>
    );
}

/* ---- Özetler ---- */

export function SubjectTable({ questions }) {
    return (
        <table className="tbl">
            <thead>
                <tr>
                    <th>Ders</th>
                    <th>En sık hata</th>
                    <th className="num">Soru</th>
                </tr>
            </thead>
            <tbody>
                {summarizeBySubject(questions).map((row) => (
                    <tr key={row.subject}>
                        <td className="text-ink">{row.subject}</td>
                        <td>{row.top.map((t) => t.short).join(', ')} <span className="text-caption whitespace-nowrap text-muted">({row.top.length > 1 && 'her biri '}{row.max} soru)</span></td>
                        <td className="num text-ink">{row.total}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export function ErrorTypeTable({ questions }) {
    const rows = ERROR_TYPES.map((type) => {
        const count = questions.filter((q) => q.error_type === type.value).length;
        return { ...type, count, percentage: Math.round((count / questions.length) * 100) };
    }).sort((a, b) => b.count - a.count);
    return (
        <table className="tbl">
            <thead>
                <tr>
                    <th>Hata türü</th>
                    <th className="hidden w-[38%] sm:table-cell"><span className="sr-only">Oran çubuğu</span></th>
                    <th className="num">Oran</th>
                    <th className="num">Soru</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.value}>
                        <td className="text-ink">{row.short}</td>
                        <td className="hidden sm:table-cell">
                            <div className="h-3 bg-cream" title={`${row.short}: ${row.count} soru`}>
                                <div className="h-3 bg-brand" style={{ width: `${row.percentage}%` }} />
                            </div>
                        </td>
                        <td className="num">%{row.percentage}</td>
                        <td className="num text-ink">{row.count}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

/* ---- Soru listesi ---- */

// selected verilirse kart açılmaz, PDF için seçilir
export function QuestionGrid({ questions, onOpen, selected }) {
    return (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {questions.map((q) => (
                <li key={q.id}>
                    <button
                        type="button"
                        onClick={() => onOpen(q)}
                        {...(selected && { role: 'checkbox', 'aria-checked': selected.has(q.id), disabled: !q.photo })}
                        className={`relative flex h-full w-full flex-col bg-surface-raised text-left hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 ${selected?.has(q.id) ? 'outline-2 -outline-offset-2 outline-ink' : ''}`}
                    >
                        {selected && q.photo && (
                            <span aria-hidden="true" className={`absolute top-3 left-3 flex h-7 w-7 items-center justify-center border border-ink ${selected.has(q.id) ? 'bg-ink text-on-brand' : 'bg-surface-raised'}`}>
                                {selected.has(q.id) && <Icon name="check" size={20} />}
                            </span>
                        )}
                        <MistakePhoto src={q.photo} alt={`${q.subject} sorusu`} className="h-48 w-full border-b border-border bg-surface-raised p-3" />
                        <span className="block px-4 py-3">
                            <span className="row-name block">{q.subject}{q.topic && `, ${q.topic}`}</span>
                            <span className="block text-caption">{errorTypeLabel(q.error_type)}{q.source && `, ${q.source}`}</span>
                            <span className="mt-1 block text-caption text-ink">{reviewStatus(q)}</span>
                            {!q.learned_at && q.last_correct === false && <span className="block text-caption text-error-text">Son tekrarda çözülemedi</span>}
                            {q.for_lesson && <span className="block text-caption text-brand-text">Derste çözülecek</span>}
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

const STATUS = [
    { value: 'active', label: 'Tekrarda' },
    { value: 'learned', label: 'Öğrenilen' },
    { value: 'all', label: 'Tümü' },
];

// pdf: { student, photoPath } (MistakePdfDialog'a gider)
export function FilteredQuestions({ questions, onOpen, pdf }) {
    const [status, setStatus] = useState('active');
    const [filters, setFilters] = useState({ subject: '', error_type: '', topic: '', source: '' });
    const [selected, setSelected] = useState(null);
    const [pdfOpen, setPdfOpen] = useState(false);

    const choices = useMemo(() => {
        const distinct = (key, rows) => [...new Set(rows.map((q) => q[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
        return {
            subject: distinct('subject', questions),
            topic: distinct('topic', questions.filter((q) => !filters.subject || q.subject === filters.subject)),
            source: distinct('source', questions),
        };
    }, [questions, filters.subject]);

    const shown = questions.filter((q) =>
        (status === 'all' || (status === 'learned') === !!q.learned_at)
        && Object.entries(filters).every(([key, value]) => !value || q[key] === value));

    // Ders değişince eski dersin konusu süzgeçte kalmasın
    const set = (key, value) => setFilters({ ...filters, ...(key === 'subject' && { topic: '' }), [key]: value });

    const select = (key, label, all, options) => options.length > 0 && (
        <Field label={label} className="min-w-0 sm:w-[210px]">
            <select value={filters[key]} onChange={(e) => set(key, e.target.value)} className="field">
                <option value="">{all}</option>
                {options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
            </select>
        </Field>
    );

    const selectable = shown.filter((q) => q.photo);
    const full = selected?.size >= MAX_PDF_QUESTIONS;
    const add = (rows) => setSelected(new Set([...selected, ...rows.map((q) => q.id)].slice(0, MAX_PDF_QUESTIONS)));
    const toggle = (q) => {
        if (!selected.has(q.id)) return add([q]);
        const next = new Set(selected);
        next.delete(q.id);
        setSelected(next);
    };

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 items-end gap-4 sm:flex sm:flex-wrap">
                <div className="col-span-2"><Choice label="Durum" options={STATUS} value={status} onChange={setStatus} /></div>
                {select('subject', 'Ders', 'Bütün dersler', choices.subject)}
                {select('error_type', 'Hata türü', 'Bütün türler', ERROR_TYPES.map((t) => ({ value: t.value, label: t.short })))}
                {select('topic', 'Konu', 'Bütün konular', choices.topic)}
                {select('source', 'Kaynak', 'Bütün kaynaklar', choices.source)}
            </div>
            {shown.length > 0 && (
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                    <span>{shown.length} soru</span>
                    {selected
                        ? selectable.some((q) => !selected.has(q.id)) && !full && <LinkButton onClick={() => add(selectable)}>Görünen soruların hepsini seç</LinkButton>
                        : selectable.length > 0 && <LinkButton onClick={() => setSelected(new Set())}>PDF için soru seç</LinkButton>}
                </div>
            )}
            {shown.length > 0
                ? <QuestionGrid questions={shown} onOpen={selected ? toggle : onOpen} selected={selected} />
                : (
                    <Empty action={<LinkButton onClick={() => { setStatus('all'); setFilters({ subject: '', error_type: '', topic: '', source: '' }); }}>Bütün soruları göster</LinkButton>}>
                        Bu seçimlere uyan soru yok.
                    </Empty>
                )}
            {selected && (
                <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border-strong bg-surface-raised px-4 py-3 sm:px-6">
                    <span role="status" className="text-ink">
                        {selected.size > 0 ? `${selected.size} soru seçildi` : 'PDF\'e girecek soruları seçin'}
                        {full && <span className="block text-caption text-muted">Bir PDF&apos;e en çok {MAX_PDF_QUESTIONS} soru girer.</span>}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-6 gap-y-3">
                        <LinkButton onClick={() => setSelected(null)}>Vazgeç</LinkButton>
                        <Button onClick={() => setPdfOpen(true)} disabled={!selected.size} className="normal-case">PDF hazırla</Button>
                    </span>
                </div>
            )}
            {pdfOpen && <MistakePdfDialog {...pdf} questions={questions.filter((q) => selected.has(q.id))} onClose={() => setPdfOpen(false)} />}
        </div>
    );
}

/* ---- Soru penceresi ---- */

export function QuestionDialog({ question: q, onClose, locked, children }) {
    const facts = [
        ['Hata türü', errorTypeLabel(q.error_type)],
        ['Konu', q.topic],
        ['Kaynak', q.source],
        ['Doğru cevap', q.correct_answer],
        ['Durum', reviewStatus(q)],
        ['Tekrar', q.review_count > 0 && `${q.review_count} kez soruldu, ${q.wrong_count} kez çözülemedi`],
        ['Eklenme', dayLabel(q.created_at)],
    ].filter(([, value]) => value);
    return (
        <Dialog title={q.subject} onClose={onClose} wide locked={locked}>
            <MistakePhoto src={q.photo} alt={`${q.subject} sorusu`} className="max-h-[60vh] min-h-24 w-full border border-border" />
            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                {facts.map(([label, value]) => (
                    <div key={label} className="contents">
                        <dt>{label}</dt>
                        <dd className="text-ink [overflow-wrap:anywhere]">{value}</dd>
                    </div>
                ))}
            </dl>
            {children}
        </Dialog>
    );
}
