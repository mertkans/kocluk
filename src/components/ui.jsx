'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import Icon from '@/components/Icon';
import { GRADE_LEVELS, gradeLabel } from '@/lib/gradeLevel';

const cx = (...parts) => parts.filter(Boolean).join(' ');

/* ---- Sayfa iskeleti ---- */

export function Page({ narrow = false, children }) {
    return <div className={cx('mx-auto w-full space-y-10', narrow ? 'max-w-[842px]' : 'max-w-[1290px]')}>{children}</div>;
}

// titleCase: sabit başlıklar için. Kişi ve ödev adları olduğu gibi yazılır.
export function PageTitle({ children, lead, back, actions, titleCase = true }) {
    return (
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                {back && (
                    <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-body hover:text-brand-text">
                        <Icon name="left" size={18} className="-ml-1" />
                        {back.label}
                    </Link>
                )}
                <h1 className={cx('text-page [overflow-wrap:anywhere]', titleCase && 'capitalize')}>{children}</h1>
                {lead && <div className="mt-2 max-w-[640px]">{lead}</div>}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3 max-sm:flex-row-reverse max-sm:justify-end">{actions}</div>}
        </div>
    );
}

export function Section({ title, aside, children }) {
    return (
        <section>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 className="text-title capitalize">{title}</h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

export function Panel({ className, children }) {
    return <div className={cx('bg-surface-raised p-6 sm:p-10', className)}>{children}</div>;
}

/* ---- Eylemler ---- */

const BUTTON =
    'inline-flex items-center justify-center gap-2 rounded-button bg-brand px-[26px] py-[13px] font-display text-label font-semibold text-on-brand capitalize transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-body';

export function Button({ href, className, type = 'button', ...props }) {
    if (href) return <Link href={href} className={cx(BUTTON, className)} {...props} />;
    return <button type={type} className={cx(BUTTON, className)} {...props} />;
}

export function LinkButton({ href, className, type = 'button', ...props }) {
    if (href) return <Link href={href} className={cx('link', className)} {...props} />;
    return <button type={type} className={cx('link', className)} {...props} />;
}

export function IconButton({ icon, label, className, size = 18, ...props }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            className={cx('inline-flex h-10 w-10 items-center justify-center rounded-control text-body transition-colors duration-200 hover:bg-cream hover:text-ink disabled:text-border-strong', className)}
            {...props}
        >
            <Icon name={icon} size={size} />
        </button>
    );
}

/* ---- Formlar ---- */

export function Field({ label, hint, optional = false, className, children }) {
    return (
        <label className={cx('block', className)}>
            <span className="mb-1.5 block text-ink">
                {label}
                {optional && <span className="text-muted"> (isteğe bağlı)</span>}
            </span>
            {children}
            {hint && <span className="mt-1.5 block text-caption text-muted">{hint}</span>}
        </label>
    );
}

// Birkaç seçenekten biri: şık sayısı, ders tipi, dönem, süzgeç.
export function Choice({ label, options, value, onChange, hideLabel = false }) {
    return (
        <div role="group" aria-label={label}>
            {!hideLabel && <span className="mb-1.5 block text-ink">{label}</span>}
            <div className="flex flex-wrap gap-y-2">
                {options.map((option) => {
                    const active = option.value === value;
                    return (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChange(option.value)}
                            className={cx(
                                '-ml-px min-h-12 border px-3 py-2 first:ml-0 sm:px-4',
                                active ? 'relative border-ink bg-ink text-on-brand' : 'border-subtle bg-surface-raised text-ink hover:bg-cream'
                            )}
                        >
                            {option.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export function GradeField({ value, onChange }) {
    return (
        <Field label="Sınıf seviyesi" hint="5–8. sınıfta testler 4 şıklı, 9. sınıf ve üzerinde 5 şıklı olur.">
            <select required value={value} onChange={(e) => onChange(e.target.value)} className="field">
                <option value="">Seviye seçin</option>
                {GRADE_LEVELS.map((grade) => <option key={grade} value={grade}>{gradeLabel(grade)}</option>)}
            </select>
        </Field>
    );
}

export function Checkbox({ label, hint, checked, onChange, disabled = false }) {
    return (
        <label className={cx('flex items-start gap-3', disabled ? 'opacity-50' : 'cursor-pointer')}>
            <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} className="mt-1 h-5 w-5 shrink-0 accent-ink" />
            <span>
                <span className="block text-ink">{label}</span>
                {hint && <span className="block text-caption text-muted">{hint}</span>}
            </span>
        </label>
    );
}

/* ---- Durumlar ---- */

export function Loading({ children = 'Yükleniyor…' }) {
    return <p role="status" className="py-20 text-center">{children}</p>;
}

export function LoadError({ message, onRetry }) {
    return (
        <Panel className="mx-auto max-w-[842px]">
            <h1 className="text-title">Sayfa yüklenemedi</h1>
            <p className="mt-2 mb-6">{message}</p>
            <Button onClick={onRetry}>Tekrar dene</Button>
        </Panel>
    );
}

export function Notice({ tone = 'error', children }) {
    return (
        <div
            role={tone === 'error' ? 'alert' : 'status'}
            className={cx(
                'border px-4 py-3',
                tone === 'error' && 'border-error text-error-text',
                tone === 'success' && 'border-success text-success-text',
                tone === 'info' && 'border-subtle text-ink'
            )}
        >
            {children}
        </div>
    );
}

export function Empty({ children, action }) {
    return (
        <div className="bg-cream px-6 py-10 sm:px-10">
            <p className="max-w-[560px] text-body">{children}</p>
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

/* ---- Sayılar ve sonuçlar ---- */

export const lira = (value) => `${Number(value).toLocaleString('tr-TR')} ₺`;

export const scoreColor = (percentage) =>
    percentage >= 70 ? 'text-success-text' : percentage >= 40 ? 'text-ink' : 'text-error-text';

// Yan yana özet sayılar: kutu yok, yalnız ince ayraç.
export function Figures({ items }) {
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:flex sm:gap-0">
            {items.map((item) => (
                <div key={item.label} className="flex flex-col-reverse justify-end sm:border-l sm:border-border-strong sm:px-8 sm:first:border-l-0 sm:first:pl-0">
                    <dt>{item.label}</dt>
                    <dd className={cx('font-display text-[32px] leading-[42px] font-semibold tabular-nums sm:text-stat', item.color || 'text-ink')}>
                        {item.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export function ResultBar({ correct, incorrect, empty }) {
    const total = correct + incorrect + empty;
    if (!total) return null;
    const parts = [
        { label: 'Doğru', value: correct, color: 'bg-success' },
        { label: 'Yanlış', value: incorrect, color: 'bg-error' },
        { label: 'Boş', value: empty, color: 'bg-border-strong' },
    ];
    return (
        <div>
            <div className="flex h-5 gap-0.5" aria-hidden="true">
                {parts.filter((p) => p.value > 0).map((p) => (
                    <div key={p.label} className={p.color} style={{ flexGrow: p.value, flexBasis: 0 }} title={`${p.label}: ${p.value} soru`} />
                ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
                {parts.map((p) => (
                    <li key={p.label} className="flex items-center gap-2">
                        <span className={cx('h-3 w-3', p.color)} aria-hidden="true" />
                        {p.label}: <span className="text-ink tabular-nums">{p.value}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

// Konu başarıları: en düşük konu üstte, çubuk ve sayılar aynı satırda.
export function TopicTable({ rows }) {
    return (
        <table className="tbl">
            <thead>
                <tr>
                    <th>Konu</th>
                    <th className="hidden w-[38%] sm:table-cell"><span className="sr-only">Başarı çubuğu</span></th>
                    <th className="num">Başarı</th>
                    <th className="num">Doğru / soru</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.id}>
                        <td className="text-ink [overflow-wrap:anywhere]">{row.name}</td>
                        <td className="hidden sm:table-cell">
                            <div className="h-3 bg-cream" title={`${row.name}: %${row.percentage}`}>
                                <div className="h-3 bg-brand" style={{ width: `${row.percentage}%` }} />
                            </div>
                        </td>
                        <td className={cx('num font-display text-[18px]', scoreColor(row.percentage))}>%{row.percentage}</td>
                        <td className="num">{row.correct} / {row.total}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export function Score({ score }) {
    return (
        <>
            <div className={cx('font-display text-[18px] font-semibold', scoreColor(score?.percentage || 0))}>%{score?.percentage || 0}</div>
            <div className="ml-auto text-caption max-sm:max-w-[84px] max-sm:whitespace-normal">
                <span className="whitespace-nowrap">{score?.correct ?? 0} doğru,</span>{' '}
                <span className="whitespace-nowrap">{score?.incorrect ?? 0} yanlış{score?.empty > 0 && ','}</span>{' '}
                {score?.empty > 0 && <span className="whitespace-nowrap">{score.empty} boş</span>}
            </div>
        </>
    );
}

// "3 test, 60 soru" / "20 soru, 5 şık"
export function assignmentSummary(a) {
    if (Array.isArray(a.tests) && a.tests.length > 1) {
        return `${a.tests.length} test, ${a.tests.reduce((sum, t) => sum + (t.question_count || 0), 0)} soru`;
    }
    return `${a.question_count} soru, ${a.option_count} şık`;
}

/* ---- Pencereler ---- */

export function Dialog({ title, onClose, wide = false, locked = false, titleCase = true, children }) {
    const boxRef = useRef(null);
    const closeRef = useRef(onClose);
    useEffect(() => { closeRef.current = locked ? null : onClose; });

    useEffect(() => {
        const opener = document.activeElement;
        // autoFocus kullanan bir alan varsa odağı ondan alma
        if (!boxRef.current?.contains(document.activeElement)) boxRef.current?.focus();
        const onKey = (e) => { if (e.key === 'Escape') closeRef.current?.(); };
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
            opener?.focus?.();
        };
    }, []);

    return (
        <div className="fixed inset-0 z-50 overflow-y-auto">
            <div className="fixed inset-0 bg-ink/60" onClick={() => closeRef.current?.()} />
            <div className="pointer-events-none relative flex min-h-full items-start justify-center p-4 sm:py-12">
                <div
                    ref={boxRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label={title}
                    tabIndex={-1}
                    className={cx('pointer-events-auto w-full bg-surface-raised p-6 outline-none sm:p-10', wide ? 'max-w-[760px]' : 'max-w-[540px]')}
                >
                    <div className="mb-6 flex items-start justify-between gap-4">
                        <h2 className={cx('text-title [overflow-wrap:anywhere]', titleCase && 'capitalize')}>{title}</h2>
                        {!locked && <IconButton icon="close" label="Kapat" size={24} onClick={onClose} className="-mt-1 -mr-2" />}
                    </div>
                    {children}
                </div>
            </div>
        </div>
    );
}

export function DialogActions({ children }) {
    return <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>;
}

export function ConfirmDialog({ title, confirmLabel, onConfirm, onClose, children }) {
    return (
        <Dialog title={title} onClose={onClose}>
            <div className="space-y-3">{children}</div>
            <DialogActions>
                <Button onClick={onConfirm}>{confirmLabel}</Button>
                <LinkButton onClick={onClose}>Vazgeç</LinkButton>
            </DialogActions>
        </Dialog>
    );
}
