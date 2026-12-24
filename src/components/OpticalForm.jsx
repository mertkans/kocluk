'use client';

import { useState, useRef, useEffect } from 'react';
import Icon from '@/components/Icon';
import { Button } from '@/components/ui';

const ALL_OPTIONS = ['A', 'B', 'C', 'D', 'E'];

// Konu seçim dropdown bileşeni
function TopicDropdown({ topics, selectedTopicId, onChange, onAddTopic }) {
    const [open, setOpen] = useState(false);
    const [addMode, setAddMode] = useState(false);
    const [newName, setNewName] = useState('');
    const ref = useRef(null);

    useEffect(() => {
        const handler = (e) => {
            if (ref.current && !ref.current.contains(e.target)) {
                setOpen(false);
                setAddMode(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const selectedTopic = topics.find((t) => t.id === selectedTopicId);

    const handleAdd = () => {
        const trimmed = newName.trim();
        if (!trimmed) return;
        onAddTopic(trimmed);
        setNewName('');
        setAddMode(false);
        setOpen(false);
    };

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className={`flex max-w-[200px] items-center gap-1 py-1 text-caption hover:text-brand-text ${selectedTopic ? 'text-ink' : 'text-body'}`}
                title={selectedTopic?.name || 'Konu seç'}
            >
                <span className="truncate">{selectedTopic?.name || 'Konu seç'}</span>
                <Icon name="down" size={16} />
            </button>

            {open && (
                <div className="absolute top-full left-0 z-40 mt-1 w-64 bg-surface-raised shadow-md sm:right-0 sm:left-auto">
                    <div className="max-h-56 overflow-y-auto py-2">
                        <button type="button" onClick={() => { onChange(null); setOpen(false); }} className="block w-full px-4 py-2 text-left hover:bg-cream">
                            Konu yok
                        </button>
                        {topics.map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => { onChange(t.id); setOpen(false); }}
                                className={`flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-ink hover:bg-cream ${t.id === selectedTopicId ? 'bg-cream' : ''}`}
                            >
                                {t.name}
                                {t.id === selectedTopicId && <Icon name="check" size={16} />}
                            </button>
                        ))}
                    </div>

                    <div className="border-t border-border px-4 py-3">
                        {addMode ? (
                            <div className="flex items-center gap-3">
                                <input
                                    type="text"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') { e.preventDefault(); handleAdd(); }
                                        if (e.key === 'Escape') setAddMode(false);
                                    }}
                                    autoFocus
                                    aria-label="Yeni konu adı"
                                    placeholder="Konu adı"
                                    className="field min-w-0 flex-1"
                                />
                                <button type="button" onClick={handleAdd} className="link">Ekle</button>
                            </div>
                        ) : (
                            <button type="button" onClick={() => setAddMode(true)} className="link">Yeni konu ekle</button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function OpticalForm({
    questionCount = 10,
    optionCount = 5,
    mode = 'student',
    initialAnswers = {},
    onSubmit,
    onChange,
    readOnly = false,
    feedback = {},
    answerKey = {},
    // Konu prop'ları (sadece teacher modunda kullanılır)
    showTopics = false,
    topics = [],
    questionTopics = {},
    onQuestionTopicsChange,
    onAddTopic,
    // Buton özelleştirme
    submitLabel,
    submitDisabled = false,
    hideSubmit = false,
}) {
    const [answers, setAnswers] = useState(initialAnswers);
    const [bulkTopicOpen, setBulkTopicOpen] = useState(false);
    const bulkRef = useRef(null);
    const currentOptions = ALL_OPTIONS.slice(0, optionCount);

    useEffect(() => {
        const handler = (e) => {
            if (bulkRef.current && !bulkRef.current.contains(e.target)) {
                setBulkTopicOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleSelect = (qNumber, option) => {
        if (readOnly) return;
        setAnswers((prev) => {
            const copy = { ...prev };
            if (copy[qNumber] === option) {
                delete copy[qNumber];
            } else {
                copy[qNumber] = option;
            }
            if (onChange) onChange(copy);
            return copy;
        });
    };

    const handleSubmit = () => {
        if (onSubmit) onSubmit(answers);
    };

    const handleBulkAssign = (topicId) => {
        // Hepsi tek seferde gönderilir; soru soru gönderilince her biri öncekini eziyordu.
        const next = {};
        for (let i = 1; i <= questionCount; i++) next[i] = topicId;
        onQuestionTopicsChange?.(topicId ? next : {});
        setBulkTopicOpen(false);
    };

    const answeredCount = Object.keys(answers).length;
    const topicAssignedCount = showTopics
        ? Object.values(questionTopics).filter(Boolean).length
        : 0;

    const bubbleClass = (option, qNumber) => {
        const isSelected = answers[qNumber] === option;
        const qFeedback = feedback[qNumber];
        if (isSelected && qFeedback === 'correct') return 'border-success-text bg-success-text text-on-brand';
        if (isSelected && qFeedback === 'incorrect') return 'border-error-text bg-error-text text-on-brand';
        if (isSelected) return 'border-ink bg-ink text-on-brand';
        if (readOnly && qFeedback && qFeedback !== 'correct' && answerKey[qNumber] === option) return 'border-2 border-success-text text-success-text font-semibold';
        if (readOnly) return 'border-border-strong text-muted';
        return 'border-subtle text-ink hover:border-ink hover:bg-cream';
    };

    const feedbackLabel = {
        correct: <span className="text-success-text">Doğru</span>,
        incorrect: <span className="text-error-text">Yanlış</span>,
        empty: <span>Boş</span>,
    };

    // Konu seçimi yoksa sorular, basılı optik formdaki gibi iki sütuna akar.
    const twoColumns = !showTopics && questionCount > 10;

    return (
        <div className="w-full">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h3 className="text-title-sm capitalize">{mode === 'teacher' ? 'Cevap anahtarı' : 'Optik form'}</h3>
                {!readOnly && (
                    <p>
                        {questionCount} sorudan <span className="text-ink tabular-nums">{answeredCount}</span> işaretli
                        {showTopics && <>, <span className="text-ink tabular-nums">{topicAssignedCount}</span> sorunun konusu belli</>}
                    </p>
                )}
            </div>

            {showTopics && !readOnly && topics.length > 0 && (
                <div className="relative mb-4 inline-block" ref={bulkRef}>
                    <button type="button" aria-expanded={bulkTopicOpen} onClick={() => setBulkTopicOpen(!bulkTopicOpen)} className="link inline-flex items-center gap-1">
                        Tüm sorulara aynı konuyu ver
                        <Icon name="down" size={16} />
                    </button>
                    {bulkTopicOpen && (
                        <div className="absolute top-full left-0 z-40 mt-1 max-h-60 w-64 overflow-y-auto bg-surface-raised py-2 shadow-md">
                            <button type="button" onClick={() => handleBulkAssign(null)} className="block w-full px-4 py-2 text-left hover:bg-cream">
                                Konuları kaldır
                            </button>
                            {topics.map((t) => (
                                <button key={t.id} type="button" onClick={() => handleBulkAssign(t.id)} className="block w-full px-4 py-2 text-left text-ink hover:bg-cream">
                                    {t.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            <ol className={twoColumns ? 'gap-x-12 md:columns-2' : ''}>
                {Array.from({ length: questionCount }, (_, i) => i + 1).map((qNumber) => (
                    <li
                        key={qNumber}
                        className={`flex break-inside-avoid flex-wrap items-center gap-x-2 gap-y-2 py-1.5 sm:gap-x-4 ${qNumber % 5 === 0 && qNumber < questionCount ? 'mb-2 border-b border-border-strong pb-3' : ''}`}
                    >
                        <span className="w-6 text-right sm:w-7 font-display text-ink tabular-nums">{qNumber}</span>

                        <div role="group" aria-label={`${qNumber}. soru`} className="flex gap-1.5 sm:gap-2">
                            {currentOptions.map((option) => (
                                <button
                                    key={option}
                                    type="button"
                                    onClick={() => handleSelect(qNumber, option)}
                                    disabled={readOnly}
                                    aria-pressed={answers[qNumber] === option}
                                    className={`flex ${readOnly ? 'h-9 w-9 sm:h-10 sm:w-10' : 'h-10 w-10'} touch-manipulation items-center justify-center rounded-full border font-display text-[16px] leading-none ${bubbleClass(option, qNumber)}`}
                                >
                                    {option}
                                </button>
                            ))}
                        </div>

                        {showTopics && !readOnly && (
                            <div className="ml-10 sm:ml-auto">
                                <TopicDropdown
                                    topics={topics}
                                    selectedTopicId={questionTopics[qNumber] || null}
                                    onChange={(topicId) => onQuestionTopicsChange?.({ ...questionTopics, [qNumber]: topicId })}
                                    onAddTopic={(name) => onAddTopic?.(name)}
                                />
                            </div>
                        )}

                        {showTopics && readOnly && questionTopics[qNumber] && (
                            <span className="text-caption">{topics.find((t) => t.id === questionTopics[qNumber])?.name || ''}</span>
                        )}

                        {feedback[qNumber] && <span className="text-caption">{feedbackLabel[feedback[qNumber]]}</span>}
                    </li>
                ))}
            </ol>

            {!hideSubmit && !readOnly && (
                <Button onClick={handleSubmit} disabled={submitDisabled || answeredCount === 0} className="mt-6">
                    {submitLabel || (mode === 'teacher' ? 'Cevap anahtarını kaydet' : 'Cevaplarımı gönder')}
                </Button>
            )}
        </div>
    );
}
