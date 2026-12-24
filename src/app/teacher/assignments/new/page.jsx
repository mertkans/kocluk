'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import OpticalForm from '@/components/OpticalForm';
import TestBox from '@/components/TestBox';
import { Button, Checkbox, Empty, Field, LinkButton, Loading, Page, PageTitle, Panel, Section } from '@/components/ui';
import { gradeLabel, keepValidAnswers, OPTION_GROUPS, optionCountFor } from '@/lib/gradeLevel';
import { format } from 'date-fns';

// ─── Tek bir test kartı bileşeni ──────────────────────────────────────────────
function TestCard({
    test,
    index,
    totalCount,
    optionCount,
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

    const handleAnswerKeyChange = (answers) => {
        updateField('answer_key', answers);
    };

    const matchingTemplates = answerKeyTemplates.filter((t) => t.option_count === optionCount);
    const hiddenCount = answerKeyTemplates.length - matchingTemplates.length;
    const templateGroups = {};
    matchingTemplates.forEach((t) => {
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
            {matchingTemplates.length > 0 && (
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
                                    <option key={t.id} value={t.id}>{t.name} ({t.question_count} soru)</option>
                                ))}
                            </optgroup>
                        ))}
                    </select>
                </Field>
            )}

            {hiddenCount > 0 && (
                <p className="text-caption">
                    {optionCount === 4 ? 5 : 4} şıklı {hiddenCount} hazır anahtar, seçtiğiniz öğrencilere uymadığı için listede yok.
                </p>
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

            <Field label="Soru sayısı">
                <input
                    type="number" min={1} max={100}
                    value={test.question_count}
                    onChange={(e) => updateField('question_count', Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
                    className="field"
                />
            </Field>

            <OpticalForm
                key={`test-${index}-${test.applied_template?.id ?? 'manual'}`}
                questionCount={test.question_count}
                optionCount={optionCount}
                mode="teacher"
                initialAnswers={test.answer_key}
                showTopics={true}
                topics={topics}
                questionTopics={test.question_topics || {}}
                onQuestionTopicsChange={(questionTopics) => updateField('question_topics', questionTopics)}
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
    const [step, setStep] = useState('students');
    const [saving, setSaving] = useState(false);

    // Ayarlar
    const [title, setTitle] = useState('');
    const [dueDate, setDueDate] = useState('');

    // Çoklu testler
    const [tests, setTests] = useState([createEmptyTest(0)]);

    // Öğrenci seçimi
    const [students, setStudents] = useState([]);
    const [studentsLoading, setStudentsLoading] = useState(true);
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
        setStudentsLoading(false);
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
                option_count: optionCount,
                answer_key: keepValidAnswers(t.answer_key, optionCount),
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
                    due_date: dueDate ? new Date(dueDate).toISOString() : null,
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

            window.location.assign('/teacher');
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

    // Şık sayısı seçilen öğrencilerin seviyesinden gelir; bir ödevde iki ayrı şık sayısı olamaz.
    const optionCount = optionCountFor(students.find((s) => s.id === selectedStudents[0])?.class_level);
    const studentGroups = OPTION_GROUPS
        .map((group) => ({ ...group, students: students.filter((s) => optionCountFor(s.class_level) === group.value) }))
        .filter((group) => group.students.length > 0);
    const studentsWithoutGrade = students.filter((s) => !optionCountFor(s.class_level));

    const toggleGroup = (group) => {
        const ids = group.students.map((s) => s.id);
        setSelectedStudents(ids.every((id) => selectedStudents.includes(id)) ? [] : ids);
    };

    // Öğrenciler değişip şık sayısı da değiştiyse eski şıklara göre girilmiş cevaplar ayıklanır.
    const goToTests = () => {
        setTests((prev) => prev.map((t) => (
            t.applied_template && t.applied_template.option_count !== optionCount
                ? { ...t, applied_template: null, name: '', answer_key: {}, question_topics: {} }
                : { ...t, answer_key: keepValidAnswers(t.answer_key, optionCount) }
        )));
        setStep('tests');
        window.scrollTo(0, 0);
    };

    // Validasyon: En az bir testte cevap girilmiş mi?
    const hasAtLeastOneAnswer = tests.some((t) => Object.keys(t.answer_key || {}).length > 0);
    const canSave = title.trim() && hasAtLeastOneAnswer;

    // Toplam soru sayısı
    const totalQuestions = tests.reduce((sum, t) => sum + t.question_count, 0);
    const totalAnswered = tests.reduce((sum, t) => sum + Object.keys(t.answer_key || {}).length, 0);

    if (studentsLoading) return <Loading />;

    if (step === 'students') {
        return (
            <Page narrow>
                <PageTitle
                    back={{ href: '/teacher/assignments', label: 'Ödevler' }}
                    lead="Önce öğrencileri seçin. Testlerin şık sayısı sınıf seviyesine göre ayarlanır."
                >
                    Ödevi kime veriyorsunuz?
                </PageTitle>

                {students.length === 0 && (
                    <Empty action={<LinkButton href="/teacher/students">Öğrenci ekleyin</LinkButton>}>
                        Henüz öğrenciniz yok. Ödevi verebilmek için önce öğrenci ekleyin.
                    </Empty>
                )}

                {studentGroups.map((group) => {
                    const locked = optionCount !== null && optionCount !== group.value;
                    const allSelected = group.students.every((s) => selectedStudents.includes(s.id));
                    return (
                        <Section
                            key={group.value}
                            title={group.label}
                            aside={!locked && (
                                <LinkButton onClick={() => toggleGroup(group)}>{allSelected ? 'Seçimi kaldır' : 'Tümünü seç'}</LinkButton>
                            )}
                        >
                            <Panel>
                                {locked && (
                                    <p className="mb-4">Şık sayısı farklı olduğu için bu öğrencilere ayrı bir ödev verin.</p>
                                )}
                                <div className="space-y-4">
                                    {group.students.map((s) => (
                                        <Checkbox
                                            key={s.id}
                                            label={s.name}
                                            hint={gradeLabel(s.class_level)}
                                            checked={selectedStudents.includes(s.id)}
                                            disabled={locked}
                                            onChange={() => toggleStudent(s.id)}
                                        />
                                    ))}
                                </div>
                            </Panel>
                        </Section>
                    );
                })}

                {studentsWithoutGrade.length > 0 && (
                    <Section title="Sınıf seviyesi girilmemiş">
                        <Panel>
                            <p className="mb-4">Bu öğrencilere ödev vermek için önce “Bilgileri düzenle” bölümünden sınıf seviyesini girin.</p>
                            <ul className="space-y-2">
                                {studentsWithoutGrade.map((s) => (
                                    <li key={s.id}><LinkButton href={`/teacher/students/${s.id}`}>{s.name}</LinkButton></li>
                                ))}
                            </ul>
                        </Panel>
                    </Section>
                )}

                {studentGroups.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                        <Button onClick={goToTests} disabled={selectedStudents.length === 0}>Testlere geç</Button>
                        <p><span className="text-ink">{selectedStudents.length}</span> öğrenci seçili</p>
                    </div>
                )}
            </Page>
        );
    }

    return (
        <Page narrow>
            <PageTitle
                lead={
                    <>
                        {selectedStudents.length} öğrenci seçili, testler {optionCount} şıklı.{' '}
                        <LinkButton onClick={() => setStep('students')}>Öğrencileri değiştir</LinkButton>
                    </>
                }
            >
                Yeni ödev
            </PageTitle>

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
                            test={{ ...test, option_count: optionCount }}
                            index={index}
                            totalCount={tests.length}
                            optionCount={optionCount}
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
                <Button onClick={handleSave} disabled={saving || !canSave}>{saving ? 'Kaydediliyor…' : 'Ödevi ver'}</Button>
                {!canSave && (
                    <p className="mt-3">
                        {title.trim() ? 'Ödevi vermek için en az bir testin cevap anahtarını girin.' : 'Ödevi vermek için ödev başlığını yazın.'}
                    </p>
                )}
            </div>
        </Page>
    );
}
