'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import OpticalForm from '@/components/OpticalForm';
import TestBox from '@/components/TestBox';
import { Button, Field, LinkButton, Loading, Page, PageTitle, Panel, Section } from '@/components/ui';
import { getAssignmentTests } from '@/lib/evaluate';
import { format } from 'date-fns';

export default function EditAssignmentPage() {
    const { id } = useParams();
    const { profile } = useAuth();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [title, setTitle] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [tests, setTests] = useState([]);
    const [topics, setTopics] = useState([]);
    const [answerKeyTemplates, setAnswerKeyTemplates] = useState([]);
    const [isLegacy, setIsLegacy] = useState(false); // eski format ödev mi?

    useEffect(() => {
        if (profile && id) fetchData();
    }, [profile, id]);

    const fetchData = async () => {
        setLoading(true);

        const { data: assignment } = await supabase
            .from('assignments')
            .select('*')
            .eq('id', id)
            .single();

        if (assignment) {
            setTitle(assignment.title);

            if (assignment.due_date) {
                const d = new Date(assignment.due_date);
                setDueDate(format(d, "yyyy-MM-dd'T'HH:mm"));
            }

            // Test listesini çıkar
            const assignmentTests = getAssignmentTests(assignment);
            const legacy = !assignment.tests || !Array.isArray(assignment.tests) || assignment.tests.length === 0;
            setIsLegacy(legacy);

            setTests(assignmentTests.map((t, i) => ({
                ...t,
                _expanded: false,
            })));
        }

        const { data: topicsData } = await supabase
            .from('topics')
            .select('id, name')
            .eq('teacher_id', profile.id)
            .order('name');
        setTopics(topicsData || []);

        const { data: templatesData } = await supabase
            .from('answer_key_templates')
            .select('id, name, question_count, option_count, answer_key, category')
            .eq('teacher_id', profile.id)
            .order('name');
        setAnswerKeyTemplates(templatesData || []);

        setLoading(false);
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
            alert(error.code === '23505' ? 'Bu konu zaten mevcut.' : error.message);
            return;
        }
        setTopics((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    };

    const updateTest = useCallback((index, updatedTest) => {
        setTests((prev) => prev.map((t, i) => (i === index ? updatedTest : t)));
    }, []);

    const handleSave = async () => {
        if (!title.trim()) {
            alert('Ödev başlığı boş olamaz.');
            return;
        }
        setSaving(true);

        // Tests dizisini temizle
        const cleanTests = tests.map((t, i) => ({
            id: t.id || `test_${i}`,
            name: t.name || `Test ${i + 1}`,
            question_count: t.question_count,
            option_count: t.option_count,
            answer_key: t.answer_key,
            question_topics: t.question_topics || {},
        }));

        const firstTest = cleanTests[0];

        const updatePayload = {
            title,
            due_date: dueDate ? new Date(dueDate).toISOString() : null,
            // Ana alanları ilk testten güncelle (geriye dönük uyumluluk)
            question_count: firstTest.question_count,
            option_count: firstTest.option_count,
            answer_key: firstTest.answer_key,
            question_topics: firstTest.question_topics,
            tests: cleanTests,
        };

        const { error } = await supabase
            .from('assignments')
            .update(updatePayload)
            .eq('id', id);

        if (error) {
            alert('Güncelleme hatası: ' + error.message);
        } else {
            window.location.href = `/teacher/assignments/${id}`;
        }
        setSaving(false);
    };

    if (loading) return <Loading />;

    return (
        <Page narrow>
            <PageTitle back={{ href: `/teacher/assignments/${id}`, label: 'Ödeve dön' }}>Ödevi düzenle</PageTitle>

            <Panel className="space-y-5">
                <Field label="Ödev başlığı">
                    <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="field" />
                </Field>
                <Field
                    label="Son teslim tarihi"
                    optional
                    hint="Bu tarihten sonra gelen ödevler “Geç teslim” olarak işaretlenir. Süreyi kaldırmak için alanı boşaltın."
                >
                    <input type="datetime-local" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="field" />
                </Field>
            </Panel>

            <Section title="Testler">
                <div className="space-y-4">
                    {tests.map((test, index) => {
                        const expanded = test._expanded;
                        const qt = test.question_topics || {};
                        return (
                            <TestBox
                                key={test.id}
                                test={test}
                                index={index}
                                expanded={expanded}
                                onToggle={() => updateTest(index, { ...test, _expanded: !expanded })}
                            >
                                <Field label="Test adı">
                                    <input type="text" value={test.name} onChange={(e) => updateTest(index, { ...test, name: e.target.value })} className="field" />
                                </Field>
                                <p>
                                    Bu testte {test.question_count} soru ve {test.option_count} şık var. Ödev oluşturulduktan sonra bu sayılar değiştirilemez.
                                </p>
                                <OpticalForm
                                    questionCount={test.question_count}
                                    optionCount={test.option_count}
                                    mode="teacher"
                                    initialAnswers={test.answer_key}
                                    showTopics={true}
                                    topics={topics}
                                    questionTopics={qt}
                                    onQuestionTopicChange={(qNumber, topicId) => {
                                        const newTopics = { ...qt, [qNumber]: topicId };
                                        updateTest(index, { ...test, question_topics: newTopics });
                                    }}
                                    onAddTopic={handleAddTopic}
                                    onChange={(answers) => {
                                        updateTest(index, { ...test, answer_key: answers });
                                    }}
                                    hideSubmit={true}
                                />
                            </TestBox>
                        );
                    })}
                </div>
            </Section>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <Button onClick={handleSave} disabled={saving || !title.trim()}>
                    {saving ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}
                </Button>
                <LinkButton onClick={() => router.back()}>Vazgeç</LinkButton>
            </div>
        </Page>
    );
}
