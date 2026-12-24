'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { apiFetch } from '@/lib/apiFetch';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { assignmentSummary, Button, Choice, ConfirmDialog, Empty, Field, Figures, GradeField, LinkButton, Loading, Notice, Page, PageTitle, Panel, ResultBar, Score, scoreColor, Section, TopicTable } from '@/components/ui';
import { subDays, subMonths, startOfDay } from 'date-fns';
import { getAssignmentTests } from '@/lib/evaluate';
import { gradeLabel, parseGrade } from '@/lib/gradeLevel';

const TIME_FILTERS = [
    { key: 'week', label: '1 hafta' },
    { key: 'month', label: '1 ay' },
    { key: '3months', label: '3 ay' },
    { key: 'all', label: 'Tümü' },
];

function getFilterDate(filterKey) {
    const today = startOfDay(new Date());
    switch (filterKey) {
        case 'week':
            return subDays(today, 7);
        case 'month':
            return subMonths(today, 1);
        case '3months':
            return subMonths(today, 3);
        default:
            return null;
    }
}

function safeFormatDate(dateStr) {
    if (!dateStr) return 'Tarih yok';
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? 'Geçersiz tarih' : d.toLocaleDateString('tr-TR');
}

export default function StudentDetailPage() {
    const { id } = useParams();
    const { profile } = useAuth();
    const [student, setStudent] = useState(null);
    const [submissions, setSubmissions] = useState([]);
    const [topics, setTopics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [timeFilter, setTimeFilter] = useState('all');
    const [selectedSubs, setSelectedSubs] = useState([]);

    const [newPassword, setNewPassword] = useState(null);
    const [confirmPassword, setConfirmPassword] = useState(false);
    const [passwordLoading, setPasswordLoading] = useState(false);

    const [editing, setEditing] = useState(false);
    const [editData, setEditData] = useState({ name: '', email: '', phone: '', classId: '', gradeLevel: '', defaultLessonPrice: '' });
    const [editLoading, setEditLoading] = useState(false);
    const [editError, setEditError] = useState('');
    const [classes, setClasses] = useState([]);

    // Notlar
    const [notes, setNotes] = useState([]);
    const [noteContent, setNoteContent] = useState('');
    const [noteSaving, setNoteSaving] = useState(false);

    useEffect(() => {
        if (profile && id) fetchData();
    }, [profile, id]);

    const fetchData = async () => {
        setLoading(true);

        const { data: studentData } = await supabase
            .from('users')
            .select('*')
            .eq('id', id)
            .single();
        setStudent(studentData);

        const { data: subsData } = await supabase
            .from('submissions')
            .select('*, assignments!submissions_assignment_id_fkey(id, title, question_count, option_count, answer_key, question_topics, tests, created_at, due_date)')
            .eq('student_id', id);
        setSubmissions(subsData || []);

        const { data: topicsData } = await supabase
            .from('topics')
            .select('id, name')
            .eq('teacher_id', profile.id);
        setTopics(topicsData || []);

        // Sınıfları çek (düzenleme formu için)
        const { data: classData, error: classError } = await supabase
            .from('classes')
            .select('id, name')
            .eq('teacher_id', profile.id)
            .order('name');
        if (!classError) setClasses(classData || []);

        // Öğrenci notlarını çek
        const { data: notesData } = await supabase
            .from('student_notes')
            .select('*')
            .eq('student_id', id)
            .eq('teacher_id', profile.id)
            .order('created_at', { ascending: false });
        setNotes(notesData || []);

        setLoading(false);
    };

    const handleNewPassword = async () => {
        setConfirmPassword(false);
        setPasswordLoading(true);
        try {
            const res = await apiFetch(`/api/students/${id}/password`, { method: 'POST' });
            const data = await res.json();
            if (data.success) setNewPassword(data.password);
            else alert(data.error || 'Yeni şifre verilemedi.');
        } catch {
            alert('Bir hata oluştu.');
        } finally {
            setPasswordLoading(false);
        }
    };

    const startEditing = () => {
        setEditData({
            name: student.name || '',
            email: student.email || '',
            phone: student.phone || '',
            classId: student.class_id || '',
            gradeLevel: parseGrade(student.class_level),
            defaultLessonPrice: student.default_lesson_price ?? '',
        });
        setEditError('');
        setEditing(true);
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        setEditLoading(true);
        setEditError('');
        try {
            const res = await apiFetch(`/api/students/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(editData),
            });
            const data = await res.json();
            if (data.success) {
                setEditing(false);
                fetchData();
            } else {
                setEditError(data.error || 'Güncelleme başarısız.');
            }
        } catch {
            setEditError('Bir hata oluştu.');
        }
        setEditLoading(false);
    };

    const handleAddNote = async () => {
        const trimmed = noteContent.trim();
        if (!trimmed) return;
        setNoteSaving(true);
        const { data, error } = await supabase
            .from('student_notes')
            .insert([{ teacher_id: profile.id, student_id: id, content: trimmed }])
            .select()
            .single();
        if (!error && data) {
            setNotes(prev => [data, ...prev]);
            setNoteContent('');
        } else if (error) {
            alert('Not eklenemedi: ' + error.message);
        }
        setNoteSaving(false);
    };

    const handleDeleteNote = async (noteId) => {
        if (!confirm('Bu notu silmek istediğinizden emin misiniz?')) return;
        const { error } = await supabase
            .from('student_notes')
            .delete()
            .eq('id', noteId);
        if (!error) {
            setNotes(prev => prev.filter(n => n.id !== noteId));
        }
    };

    // Zaman filtresi
    const filteredSubmissions = useMemo(() => {
        const cutoff = getFilterDate(timeFilter);
        if (!cutoff) return submissions;
        return submissions.filter((s) => {
            if (!s.submitted_at) return false;
            const d = new Date(s.submitted_at);
            if (isNaN(d.getTime())) return false;
            return d >= cutoff;
        });
    }, [submissions, timeFilter]);

    useEffect(() => {
        setSelectedSubs(filteredSubmissions.map(s => s.id));
    }, [filteredSubmissions]);

    const activeSubmissions = useMemo(() => {
        return filteredSubmissions.filter(s => selectedSubs.includes(s.id));
    }, [filteredSubmissions, selectedSubs]);

    const overallStats = useMemo(() => {
        let totalQuestions = 0, correct = 0, incorrect = 0, empty = 0;
        for (const sub of activeSubmissions) {
            const assignment = sub.assignments;
            if (!assignment) continue;

            const tests = getAssignmentTests(assignment);
            const studentAnswersRaw = sub.answers || {};

            // Detect format: if answers has test IDs as keys (multi-test) or question numbers (old format)
            const isNestedFormat = tests.length > 0 && typeof studentAnswersRaw[tests[0].id] === 'object';

            for (const test of tests) {
                const answerKey = test.answer_key || {};
                // Get student answers for this specific test
                let studentAnswers;
                if (isNestedFormat) {
                    studentAnswers = studentAnswersRaw[test.id] || {};
                } else if (tests.length === 1) {
                    // Old single-test format: answers are flat
                    studentAnswers = studentAnswersRaw;
                } else {
                    studentAnswers = {};
                }

                totalQuestions += Object.keys(answerKey).length;
                for (const [qNum, correctAns] of Object.entries(answerKey)) {
                    const sa = studentAnswers[qNum];
                    if (!sa) empty++;
                    else if (sa === correctAns) correct++;
                    else incorrect++;
                }
            }
        }
        const percentage = totalQuestions > 0 ? Math.round((correct / totalQuestions) * 100) : 0;
        return { totalQuestions, correct, incorrect, empty, percentage, assignmentCount: activeSubmissions.length };
    }, [activeSubmissions]);

    const topicStats = useMemo(() => {
        const topicMap = {};
        for (const sub of activeSubmissions) {
            const assignment = sub.assignments;
            if (!assignment) continue;

            const tests = getAssignmentTests(assignment);
            const studentAnswersRaw = sub.answers || {};
            const isNestedFormat = tests.length > 0 && typeof studentAnswersRaw[tests[0].id] === 'object';

            for (const test of tests) {
                const answerKey = test.answer_key || {};
                const questionTopics = test.question_topics || {};

                let studentAnswers;
                if (isNestedFormat) {
                    studentAnswers = studentAnswersRaw[test.id] || {};
                } else if (tests.length === 1) {
                    studentAnswers = studentAnswersRaw;
                } else {
                    studentAnswers = {};
                }

                for (const [qNum, correctAns] of Object.entries(answerKey)) {
                    const topicId = questionTopics[qNum];
                    if (!topicId) continue;
                    if (!topicMap[topicId]) topicMap[topicId] = { total: 0, correct: 0, incorrect: 0, empty: 0 };
                    const sa = studentAnswers[qNum];
                    topicMap[topicId].total++;
                    if (!sa) topicMap[topicId].empty++;
                    else if (sa === correctAns) topicMap[topicId].correct++;
                    else topicMap[topicId].incorrect++;
                }
            }
        }
        return Object.entries(topicMap)
            .map(([topicId, stats]) => {
                const topic = topics.find((t) => t.id === topicId);
                return { id: topicId, name: topic?.name || 'Bilinmeyen', ...stats, percentage: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0 };
            })
            .sort((a, b) => a.percentage - b.percentage);
    }, [activeSubmissions, topics]);

    if (loading || !student) return <Loading />;

    const allSelected = selectedSubs.length === filteredSubmissions.length;

    return (
        <Page>
            <PageTitle
                titleCase={false}
                back={{ href: '/teacher/students', label: 'Öğrenciler' }}
                lead={
                    <>
                        <span className="block">{gradeLabel(student.class_level) || 'Sınıf seviyesi girilmemiş'}</span>
                        <span className="[overflow-wrap:anywhere]">{student.email}</span>
                        {student.phone && <span className="block">{student.phone}</span>}
                        <span className="block">
                            {newPassword
                                ? <>Yeni şifre: <span className="font-mono font-bold text-ink">{newPassword}</span> (şimdi not alın, bir daha gösterilmez)</>
                                : (
                                    <LinkButton onClick={() => setConfirmPassword(true)} disabled={passwordLoading}>
                                        {passwordLoading ? 'Şifre hazırlanıyor…' : 'Yeni şifre ver'}
                                    </LinkButton>
                                )}
                        </span>
                    </>
                }
                actions={
                    <>
                        {!editing && <LinkButton onClick={startEditing}>Bilgileri düzenle</LinkButton>}
                        <LinkButton href={`/teacher/students/${id}/lessons`}>Ders ve ödemeler</LinkButton>
                        <LinkButton href={`/teacher/mistakes/${id}`}>Hata defteri</LinkButton>
                    </>
                }
            >
                {student.name}
            </PageTitle>

            {confirmPassword && (
                <ConfirmDialog title="Yeni şifre verilsin mi?" confirmLabel="Yeni şifre ver" onConfirm={handleNewPassword} onClose={() => setConfirmPassword(false)}>
                    <p>Öğrencinin şu anki şifresi çalışmaz olur. Yeni şifreyi öğrenciye siz iletirsiniz.</p>
                </ConfirmDialog>
            )}

            {editing && (
                <Panel className="max-w-[842px]">
                    <h2 className="mb-6 text-title capitalize">Bilgileri düzenle</h2>
                    {editError && <div className="mb-6"><Notice>{editError}</Notice></div>}

                    <form onSubmit={handleSaveEdit}>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field label="Ad soyad" className="sm:col-span-2">
                                <input type="text" required value={editData.name} onChange={(e) => setEditData({ ...editData, name: e.target.value })} className="field" />
                            </Field>
                            <Field label="E-posta">
                                <input type="email" value={editData.email} onChange={(e) => setEditData({ ...editData, email: e.target.value })} className="field" />
                            </Field>
                            <Field label="Telefon">
                                <input type="tel" value={editData.phone} onChange={(e) => setEditData({ ...editData, phone: e.target.value })} placeholder="05XX XXX XX XX" className="field" />
                            </Field>
                            <GradeField value={editData.gradeLevel} onChange={(gradeLevel) => setEditData({ ...editData, gradeLevel })} />
                            {classes.length === 0 ? (
                                <div>
                                    <span className="mb-1.5 block text-ink">Sınıf</span>
                                    <p>Henüz <LinkButton href="/teacher/classes">sınıf oluşturmadınız</LinkButton>.</p>
                                </div>
                            ) : (
                                <Field label="Sınıf">
                                    <select value={editData.classId} onChange={(e) => setEditData({ ...editData, classId: e.target.value })} className="field">
                                        <option value="">Sınıf seçin</option>
                                        {classes.map(c => (
                                            <option key={c.id} value={c.id}>{c.name}</option>
                                        ))}
                                    </select>
                                </Field>
                            )}
                            <Field label="Ders ücreti (₺)" hint="Ajandaya ders eklerken kendiliğinden yazılır.">
                                <input type="number" min="0" step="1" value={editData.defaultLessonPrice} onChange={(e) => setEditData({ ...editData, defaultLessonPrice: e.target.value })} className="field" />
                            </Field>
                        </div>
                        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                            <Button type="submit" disabled={editLoading}>{editLoading ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</Button>
                            <LinkButton onClick={() => setEditing(false)}>Vazgeç</LinkButton>
                        </div>
                    </form>
                </Panel>
            )}

            <Section title="Sonuçlar">
                <div className="mb-8">
                    <Choice
                        label="Dönem"
                        hideLabel
                        value={timeFilter}
                        onChange={setTimeFilter}
                        options={TIME_FILTERS.map((f) => ({ value: f.key, label: f.label }))}
                    />
                </div>

                {filteredSubmissions.length === 0 ? (
                    <Empty>
                        {timeFilter === 'all' ? 'Bu öğrenci henüz ödev teslim etmedi.' : 'Seçtiğiniz dönemde teslim edilen ödev yok.'}
                    </Empty>
                ) : (
                    <div className="space-y-8">
                        <Figures
                            items={[
                                { label: 'Ödev', value: overallStats.assignmentCount },
                                { label: 'Soru', value: overallStats.totalQuestions },
                                { label: 'Başarı', value: `%${overallStats.percentage}`, color: scoreColor(overallStats.percentage) },
                            ]}
                        />
                        {overallStats.totalQuestions > 0 && (
                            <Panel><ResultBar correct={overallStats.correct} incorrect={overallStats.incorrect} empty={overallStats.empty} /></Panel>
                        )}
                    </div>
                )}
            </Section>

            {topicStats.length > 0 && (
                <Section title="Konu başarıları">
                    <TopicTable rows={topicStats} />
                </Section>
            )}

            {filteredSubmissions.length > 0 && (
                <Section
                    title="Teslim ettiği ödevler"
                    aside={
                        <LinkButton onClick={() => setSelectedSubs(allSelected ? [] : filteredSubmissions.map(s => s.id))}>
                            {allSelected ? 'Tüm seçimleri kaldır' : 'Tümünü seç'}
                        </LinkButton>
                    }
                >
                    <p className="mb-4">Yukarıdaki sonuçlara yalnız işaretli ödevler katılır.</p>
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th className="w-1"><span className="sr-only">Sonuçlara kat</span></th>
                                <th>Ödev</th>
                                <th className="hidden sm:table-cell">Teslim</th>
                                <th className="num">Sonuç</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredSubmissions.map((sub) => {
                                const a = sub.assignments;
                                if (!a) return null;
                                const isLate = a.due_date && new Date(sub.submitted_at) > new Date(a.due_date);
                                return (
                                    <tr key={sub.id}>
                                        <td className="pr-0!">
                                            <input
                                                type="checkbox"
                                                aria-label={`${a.title} sonuçlara katılsın`}
                                                checked={selectedSubs.includes(sub.id)}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedSubs(prev => [...prev, sub.id]);
                                                    } else {
                                                        setSelectedSubs(prev => prev.filter(sid => sid !== sub.id));
                                                    }
                                                }}
                                                className="block h-5 w-5 accent-ink"
                                            />
                                        </td>
                                        <td>
                                            <Link href={`/teacher/assignments/${a.id}`} className="row-name">{a.title}</Link>
                                            <div className="text-caption">
                                                {assignmentSummary(a)}
                                                <span className="block sm:hidden">{safeFormatDate(sub.submitted_at)}</span>
                                                {isLate && <span className="block text-error-text">Geç teslim</span>}
                                            </div>
                                        </td>
                                        <td className="hidden whitespace-nowrap sm:table-cell">{safeFormatDate(sub.submitted_at)}</td>
                                        <td className="num"><Score score={sub.score} /></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </Section>
            )}

            <Section title="Notlar">
                <Panel>
                    <Field label="Yeni not" hint="Notları yalnız siz görürsünüz.">
                        <textarea
                            value={noteContent}
                            onChange={(e) => setNoteContent(e.target.value)}
                            rows={3}
                            className="field resize-y"
                        />
                    </Field>
                    <Button onClick={handleAddNote} disabled={noteSaving || !noteContent.trim()} className="mt-4">
                        {noteSaving ? 'Kaydediliyor…' : 'Notu kaydet'}
                    </Button>

                    {notes.length > 0 && (
                        <ul className="mt-8 divide-y divide-border border-t border-border">
                            {notes.map((note) => (
                                <li key={note.id} className="flex items-start justify-between gap-4 py-4">
                                    <div className="min-w-0">
                                        <p className="whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{note.content}</p>
                                        <p className="mt-1 text-caption">
                                            {new Date(note.created_at).toLocaleDateString('tr-TR', {
                                                day: 'numeric', month: 'long', year: 'numeric',
                                                hour: '2-digit', minute: '2-digit'
                                            })}
                                        </p>
                                    </div>
                                    <LinkButton onClick={() => handleDeleteNote(note.id)}>Sil</LinkButton>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </Section>
        </Page>
    );
}
