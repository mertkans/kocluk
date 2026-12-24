'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import OpticalForm from '@/components/OpticalForm';
import TestBox from '@/components/TestBox';
import { Button, Checkbox, Choice, Empty, Field, LinkButton, Page, PageTitle, Panel, Section } from '@/components/ui';
import { format } from 'date-fns';

// ─── Tek bir test kartı bileşeni ──────────────────────────────────────────────
function TestCard({
    test,
    index,
    totalCount,
    onUpdate,
    onRemove,
    answerKeyTemplates,
    topics,
    onAddTopic,
}) {
    const [expanded, setExpanded] = useState(test._expanded ?? true);

    const updateField = (field, value) => {
        onUpdate(index, { ...test, [field]: value });
    };

    const applyTemplate = (template) => {
        onUpdate(index, {
            ...test,
            name: template.name,
            question_count: template.question_count,
            option_count: template.option_count,
            answer_key: template.answer_key,
            applied_template: template,
            question_topics: {},
        });
    };

    const clearTemplate = () => {
        onUpdate(index, {
            ...test,
            applied_template: null,
            answer_key: {},
        });
    };

    const handleQuestionTopicChange = (qNumber, topicId) => {
        const newTopics = { ...(test.question_topics || {}) };
        newTopics[qNumber] = topicId;
        updateField('question_topics', newTopics);
    };

    const handleAnswerKeyChange = (answers) => {
        updateField('answer_key', answers);
    };

    const templateGroups = {};
    answerKeyTemplates.forEach((t) => {
        const cat = t.category || 'Kategorisiz';
        if (!templateGroups[cat]) templateGroups[cat] = [];
        templateGroups[cat].push(t);
    });
    const templateCategories = Object.keys(templateGroups).sort((a, b) => {
        if (a === 'Kategorisiz') return 1;
        if (b === 'Kategorisiz') return -1;
        return a.localeCompare(b, 'tr');
    });

    return (
        <TestBox
            test={test}
            index={index}
            expanded={expanded}
            onToggle={() => setExpanded(!expanded)}
            onRemove={totalCount > 1 ? () => onRemove(index) : undefined}
        >
            {answerKeyTemplates.length > 0 && (
                <Field
                    label="Hazır cevap anahtarı"
                    optional
                    hint={test.applied_template ? 'Test adı, soru sayısı ve cevaplar bu anahtardan alındı.' : 'Seçerseniz test adı, soru sayısı ve cevaplar kendiliğinden dolar.'}
                >
                    <select
                        value={test.applied_template?.id || ''}
                        onChange={(e) => {
                            const template = answerKeyTemplates.find((t) => String(t.id) === e.target.value);
                            if (template) applyTemplate(template);
                            else clearTemplate();
                        }}
                        className="field"
                    >
                        <option value="">Kendim gireceğim</option>
                        {templateCategories.map((cat) => (
                            <optgroup key={cat} label={cat}>
                                {templateGroups[cat].map((t) => (
                                    <option key={t.id} value={t.id}>{t.name} ({t.question_count} soru, {t.option_count} şık)</option>
                                ))}
                            </optgroup>
                        ))}
                    </select>
                </Field>
            )}

            <Field label="Test adı">
                <input
                    type="text"
                    value={test.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    placeholder={`Örn: Matematik Test ${index + 1}`}
                    className="field"
                />
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Soru sayısı">
                    <input
                        type="number" min={1} max={100}
                        value={test.question_count}
                        onChange={(e) => updateField('question_count', Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
                        className="field"
                    />
                </Field>
                <Choice
                    label="Şık sayısı"
                    value={test.option_count}
                    onChange={(count) => updateField('option_count', count)}
                    options={[{ value: 4, label: '4 (A–D)' }, { value: 5, label: '5 (A–E)' }]}
                />
            </div>

            <OpticalForm
                key={`test-${index}-${test.applied_template?.id ?? 'manual'}`}
                questionCount={test.question_count}
                optionCount={test.option_count}
                mode="teacher"
                initialAnswers={test.answer_key}
                showTopics={true}
                topics={topics}
                questionTopics={test.question_topics || {}}
                onQuestionTopicChange={handleQuestionTopicChange}
                onAddTopic={onAddTopic}
                onChange={handleAnswerKeyChange}
                hideSubmit={true}
            />
        </TestBox>
    );
}

// ─── Varsayılan boş test oluşturucu ───────────────────────────────────────────
function createEmptyTest(index) {
    return {
        id: `test_${index}`,
        name: '',
        question_count: 20,
        option_count: 5,
        answer_key: {},
        question_topics: {},
        applied_template: null,
        _expanded: true,
    };
}

// ─── Ana sayfa ────────────────────────────────────────────────────────────────
export default function NewAssignmentPage() {
    const { profile } = useAuth();
    const router = useRouter();
    const [step, setStep] = useState('testsAndSettings');
    const [saving, setSaving] = useState(false);

    // Ayarlar
    const [title, setTitle] = useState('');
    const [dueDate, setDueDate] = useState('');

    // Çoklu testler
    const [tests, setTests] = useState([createEmptyTest(0)]);

    // Öğrenci seçimi
    const [students, setStudents] = useState([]);
    const [selectedStudents, setSelectedStudents] = useState([]);

    // Yardımcı veriler
    const [topics, setTopics] = useState([]);
    const [answerKeyTemplates, setAnswerKeyTemplates] = useState([]);

    useEffect(() => {
        if (profile) {
            fetchStudents();
            fetchTopics();
            fetchAnswerKeyTemplates();
        }
    }, [profile]);

    const fetchStudents = async () => {
        const { data } = await supabase
            .from('users')
            .select('id, name, class_level')
            .eq('role', 'student')
            .eq('created_by', profile.id)
            .order('name');
        setStudents(data || []);
    };

    const fetchTopics = async () => {
        const { data } = await supabase
            .from('topics')
            .select('id, name')
            .eq('teacher_id', profile.id)
            .order('name');
        setTopics(data || []);
    };

    const fetchAnswerKeyTemplates = async () => {
        const { data } = await supabase
            .from('answer_key_templates')
            .select('id, name, question_count, option_count, answer_key, category')
            .eq('teacher_id', profile.id)
            .order('name');
        setAnswerKeyTemplates(data || []);
    };

    const handleAddTopic = async (name) => {
        const trimmed = name.trim();
        if (!trimmed) return;

        const { data, error } = await supabase
            .from('topics')
            .insert([{ teacher_id: profile.id, name: trimmed }])
            .select('id, name')
            .single();

        if (error) {
            if (error.code === '23505') {
                alert('Bu konu zaten mevcut.');
            } else {
                alert('Konu eklenemedi: ' + error.message);
            }
            return;
        }

        setTopics((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    };

    // ─── Test yönetimi ────────────────────────────────────────────────────────
    const updateTest = useCallback((index, updatedTest) => {
        setTests((prev) => prev.map((t, i) => (i === index ? updatedTest : t)));
    }, []);

    const removeTest = useCallback((index) => {
        setTests((prev) => {
            if (prev.length <= 1) return prev;
            return prev.filter((_, i) => i !== index);
        });
    }, []);

    const addTest = () => {
        // Mevcut testleri collapse et
        setTests((prev) => [
            ...prev.map((t) => ({ ...t, _expanded: false })),
            createEmptyTest(Date.now()),
        ]);
    };

    // ─── Kaydetme ─────────────────────────────────────────────────────────────
    const handleSave = async () => {
        if (selectedStudents.length === 0) {
            alert('En az bir öğrenci seçmelisiniz.');
            return;
        }
        setSaving(true);

        try {
            // Tests dizisini temizle (UI-only alanları _expanded, applied_template kaldır)
            const cleanTests = tests.map((t, i) => ({
                id: `test_${i}`,
                name: t.name || `Test ${i + 1}`,
                question_count: t.question_count,
                option_count: t.option_count,
                answer_key: t.answer_key,
                question_topics: t.question_topics || {},
            }));

            // İlk testin bilgisini ana alanlara da yaz (geriye dönük uyumluluk)
            const firstTest = cleanTests[0];

            const { data: assignment, error: aError } = await supabase
                .from('assignments')
                .insert([{
                    teacher_id: profile.id,
                    title,
                    question_count: firstTest.question_count,
                    option_count: firstTest.option_count,
                    answer_key: firstTest.answer_key,
                    question_topics: firstTest.question_topics,
                    due_date: dueDate || null,
                    tests: cleanTests,
                }])
                .select()
                .single();

            if (aError) {
                throw new Error(`Ödev kaydedilemedi: ${aError.message}`);
            }

            // Öğrenci atamalarını kaydet
            const studentInserts = selectedStudents.map((sId) => ({
                assignment_id: assignment.id,
                student_id: sId,
            }));

            const { error: sError } = await supabase
                .from('assignment_students')
                .insert(studentInserts);

            if (sError) {
                throw new Error(`Öğrenci ataması başarısız: ${sError.message}`);
            }

            window.location.href = '/teacher';
        } catch (err) {
            console.error('handleSave hata:', err);
            alert('Hata: ' + err.message);
        }
        setSaving(false);
    };

    // ─── Öğrenci seçim yardımcıları ───────────────────────────────────────────
    const toggleStudent = (id) => {
        setSelectedStudents((prev) =>
            prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
        );
    };

    const selectAll = () => {
        if (selectedStudents.length === students.length) {
            setSelectedStudents([]);
        } else {
            setSelectedStudents(students.map((s) => s.id));
        }
    };

    // Validasyon: En az bir testte cevap girilmiş mi?
    const hasAtLeastOneAnswer = tests.some((t) => Object.keys(t.answer_key || {}).length > 0);
    const canProceedToStudents = title.trim() && hasAtLeastOneAnswer;

    // Toplam soru sayısı
    const totalQuestions = tests.reduce((sum, t) => sum + t.question_count, 0);
    const totalAnswered = tests.reduce((sum, t) => sum + Object.keys(t.answer_key || {}).length, 0);

    return (
        <Page narrow>
            <PageTitle
                back={step === 'testsAndSettings' ? { href: '/teacher/assignments', label: 'Ödevler' } : undefined}
                lead={step === 'testsAndSettings' ? 'Önce testleri girin, sonra ödevi vereceğiniz öğrencileri seçin.' : `${title}: ${tests.length} test, ${totalQuestions} soru`}
            >
                {step === 'testsAndSettings' ? 'Yeni ödev' : 'Ödevi kime veriyorsunuz?'}
            </PageTitle>

            {step === 'testsAndSettings' && (
                <>
                    <Panel className="space-y-5">
                        <Field label="Ödev başlığı">
                            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Örn: Matematik LGS Deneme 1" className="field" />
                        </Field>
                        <Field label="Son teslim tarihi" optional hint="Bu tarihten sonra gelen ödevler “Geç teslim” olarak işaretlenir.">
                            <input
                                type="datetime-local"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                min={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
                                className="field"
                            />
                        </Field>
                    </Panel>

                    <Section title="Testler" aside={<span>{totalQuestions} soru, {totalAnswered} cevap girildi</span>}>
                        <div className="space-y-4">
                            {tests.map((test, index) => (
                                <TestCard
                                    key={test.id}
                                    test={test}
                                    index={index}
                                    totalCount={tests.length}
                                    onUpdate={updateTest}
                                    onRemove={removeTest}
                                    answerKeyTemplates={answerKeyTemplates}
                                    topics={topics}
                                    onAddTopic={handleAddTopic}
                                />
                            ))}
                        </div>
                        <LinkButton onClick={addTest} className="mt-4">Bir test daha ekle</LinkButton>
                    </Section>

                    <div>
                        <Button onClick={() => { if (canProceedToStudents) setStep('students'); }} disabled={!canProceedToStudents}>
                            Öğrenci seçimine geç
                        </Button>
                        {!canProceedToStudents && (
                            <p className="mt-3">
                                {title.trim() ? 'Devam etmek için en az bir testin cevap anahtarını girin.' : 'Devam etmek için ödev başlığını yazın.'}
                            </p>
                        )}
                    </div>
                </>
            )}

            {step === 'students' && (
                <>
                    {students.length === 0 ? (
                        <Empty action={<LinkButton href="/teacher/students">Öğrenci ekleyin</LinkButton>}>
                            Henüz öğrenciniz yok. Ödevi verebilmek için önce öğrenci ekleyin.
                        </Empty>
                    ) : (
                        <Panel>
                            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                                <p><span className="text-ink">{selectedStudents.length}</span> öğrenci seçili</p>
                                <LinkButton onClick={selectAll}>
                                    {selectedStudents.length === students.length ? 'Seçimi kaldır' : 'Tümünü seç'}
                                </LinkButton>
                            </div>
                            <div className="space-y-4">
                                {students.map((s) => (
                                    <Checkbox
                                        key={s.id}
                                        label={s.name}
                                        hint={s.class_level}
                                        checked={selectedStudents.includes(s.id)}
                                        onChange={() => toggleStudent(s.id)}
                                    />
                                ))}
                            </div>
                        </Panel>
                    )}

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                        <Button onClick={handleSave} disabled={saving || selectedStudents.length === 0}>
                            {saving ? 'Kaydediliyor…' : 'Ödevi ver'}
                        </Button>
                        <LinkButton onClick={() => setStep('testsAndSettings')}>Testlere dön</LinkButton>
                    </div>
                </>
            )}
        </Page>
    );
}
