'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import { Button, Empty, Field, Figures, IconButton, LinkButton, lira, Loading, Page, PageTitle, Panel, Section } from '@/components/ui';

// Virgül veya nokta ile girilen ondalıkları sayıya çevir
function parseUnit(str) {
    if (!str) return 1;
    return parseFloat(String(str).replace(',', '.')) || 1;
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T12:00:00');
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function todayLocal() {
    const now = new Date();
    return now.toISOString().split('T')[0];
}

export default function StudentLessonsPage() {
    const { id } = useParams();
    const { profile } = useAuth();

    const [student, setStudent] = useState(null);
    const [lessons, setLessons] = useState([]);
    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(true);

    // Ders ekleme formu
    const [showLessonForm, setShowLessonForm] = useState(false);
    const [lessonForm, setLessonForm] = useState({
        lesson_date: todayLocal(),
        unit: '1',
        hourlyRate: '',
        subject: '',
    });
    const [lessonSaving, setLessonSaving] = useState(false);

    // Ödeme ekleme formu
    const [showPaymentForm, setShowPaymentForm] = useState(false);
    const [paymentForm, setPaymentForm] = useState({
        payment_date: todayLocal(),
        amount: '',
        notes: '',
    });
    const [paymentSaving, setPaymentSaving] = useState(false);

    useEffect(() => {
        if (profile && id) fetchData();
    }, [profile, id]);

    const fetchData = async () => {
        setLoading(true);

        const { data: studentData } = await supabase
            .from('users')
            .select('id, name, email, phone, default_lesson_price')
            .eq('id', id)
            .single();
        setStudent(studentData);

        // Varsayılan saatlik ücretı form'a uygula
        if (studentData?.default_lesson_price) {
            setLessonForm(prev => ({ ...prev, hourlyRate: String(studentData.default_lesson_price) }));
        }

        const { data: lessonsData } = await supabase
            .from('private_lessons')
            .select('*')
            .eq('student_id', id)
            .eq('teacher_id', profile.id)
            .order('lesson_date', { ascending: false });
        setLessons(lessonsData || []);

        const { data: paymentsData } = await supabase
            .from('lesson_payments')
            .select('*')
            .eq('student_id', id)
            .eq('teacher_id', profile.id)
            .order('payment_date', { ascending: false });
        setPayments(paymentsData || []);

        setLoading(false);
    };

    const handleAddLesson = async () => {
        const unitVal = parseUnit(lessonForm.unit);
        const rate = parseFloat(lessonForm.hourlyRate);
        if (!lessonForm.lesson_date || !lessonForm.hourlyRate || isNaN(rate) || rate <= 0) return;
        const computedPrice = Math.round(unitVal * rate);
        setLessonSaving(true);
        const { data, error } = await supabase
            .from('private_lessons')
            .insert([{
                teacher_id: profile.id,
                student_id: id,
                lesson_date: lessonForm.lesson_date,
                duration_minutes: Math.round(parseUnit(lessonForm.unit) * 60),
                subject: lessonForm.subject.trim() || null,
                price: computedPrice,
            }])
            .select()
            .single();

        if (!error && data) {
            setLessons(prev => [data, ...prev].sort((a, b) => b.lesson_date.localeCompare(a.lesson_date)));
            setLessonForm({
                lesson_date: todayLocal(),
                unit: '1',
                hourlyRate: student?.default_lesson_price ? String(student.default_lesson_price) : '',
                subject: '',
            });
            setShowLessonForm(false);
        } else if (error) {
            alert('Ders eklenemedi: ' + error.message);
        }
        setLessonSaving(false);
    };

    const handleAddPayment = async () => {
        if (!paymentForm.payment_date || !paymentForm.amount) return;
        setPaymentSaving(true);
        const { data, error } = await supabase
            .from('lesson_payments')
            .insert([{
                teacher_id: profile.id,
                student_id: id,
                payment_date: paymentForm.payment_date,
                amount: parseFloat(paymentForm.amount),
                notes: paymentForm.notes.trim() || null,
            }])
            .select()
            .single();

        if (!error && data) {
            setPayments(prev => [data, ...prev].sort((a, b) => b.payment_date.localeCompare(a.payment_date)));
            setPaymentForm({ payment_date: todayLocal(), amount: '', notes: '' });
            setShowPaymentForm(false);
        } else if (error) {
            alert('Ödeme eklenemedi: ' + error.message);
        }
        setPaymentSaving(false);
    };

    const handleDeleteLesson = async (lessonId) => {
        if (!confirm('Bu ders kaydını silmek istediğinizden emin misiniz?')) return;
        const { error } = await supabase.from('private_lessons').delete().eq('id', lessonId);
        if (!error) setLessons(prev => prev.filter(l => l.id !== lessonId));
    };

    const handleDeletePayment = async (paymentId) => {
        if (!confirm('Bu ödeme kaydını silmek istediğinizden emin misiniz?')) return;
        const { error } = await supabase.from('lesson_payments').delete().eq('id', paymentId);
        if (!error) setPayments(prev => prev.filter(p => p.id !== paymentId));
    };

    if (loading || !student) return <Loading />;

    // Hesaplamalar
    const totalCharged = lessons.reduce((sum, l) => sum + Number(l.price), 0);
    const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const balance = totalPaid - totalCharged; // pozitif = alacak, negatif = borç

    // Birleşik zaman çizelgesi (en yeni üstte)
    const timeline = [
        ...lessons.map(l => ({ ...l, _type: 'lesson' })),
        ...payments.map(p => ({ ...p, _type: 'payment' })),
    ].sort((a, b) => {
        const dateA = a._type === 'lesson' ? a.lesson_date : a.payment_date;
        const dateB = b._type === 'lesson' ? b.lesson_date : b.payment_date;
        return dateB.localeCompare(dateA);
    });

    const unit = parseUnit(lessonForm.unit);
    const rate = parseFloat(lessonForm.hourlyRate);

    return (
        <Page>
            <PageTitle
                titleCase={false}
                back={{ href: `/teacher/students/${id}`, label: student.name }}
                actions={
                    <>
                        <LinkButton onClick={() => { setShowPaymentForm(!showPaymentForm); setShowLessonForm(false); }}>Ödeme ekle</LinkButton>
                        <Button onClick={() => { setShowLessonForm(!showLessonForm); setShowPaymentForm(false); }}>Ders ekle</Button>
                    </>
                }
            >
                Ders ve Ödemeler
            </PageTitle>

            <Figures
                items={[
                    { label: 'Ders', value: lessons.length },
                    { label: 'Toplam ücret', value: lira(totalCharged) },
                    { label: 'Ödenen', value: lira(totalPaid) },
                    {
                        label: balance > 0 ? 'Fazla ödeme' : 'Kalan borç',
                        value: lira(Math.abs(balance)),
                        color: balance < 0 ? 'text-error-text' : balance > 0 ? 'text-success-text' : undefined,
                    },
                ]}
            />

            {showLessonForm && (
                <Panel className="max-w-[842px]">
                    <h2 className="mb-6 text-title capitalize">Yeni ders</h2>
                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="Tarih">
                            <input type="date" value={lessonForm.lesson_date} onChange={e => setLessonForm({ ...lessonForm, lesson_date: e.target.value })} className="field" />
                        </Field>
                        <Field label="Konu" optional>
                            <input type="text" value={lessonForm.subject} onChange={e => setLessonForm({ ...lessonForm, subject: e.target.value })} placeholder="Örn: Türev" className="field" />
                        </Field>
                        <Field label="Süre (saat)" hint="Bir buçuk saat için 1,5 yazın.">
                            <input type="text" inputMode="decimal" value={lessonForm.unit} onChange={e => setLessonForm({ ...lessonForm, unit: e.target.value })} className="field" />
                        </Field>
                        <Field label="Saat ücreti (₺)">
                            <input type="number" min="0" step="1" value={lessonForm.hourlyRate} onChange={e => setLessonForm({ ...lessonForm, hourlyRate: e.target.value })} className="field" />
                        </Field>
                    </div>
                    {rate > 0 && (
                        <p className="mt-5">
                            Ders ücreti: <span className="font-display text-[18px] text-ink">{lira(Math.round(unit * rate))}</span>
                        </p>
                    )}
                    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                        <Button onClick={handleAddLesson} disabled={lessonSaving || !lessonForm.lesson_date || !lessonForm.hourlyRate || rate <= 0}>
                            {lessonSaving ? 'Kaydediliyor…' : 'Dersi kaydet'}
                        </Button>
                        <LinkButton onClick={() => setShowLessonForm(false)}>Vazgeç</LinkButton>
                    </div>
                </Panel>
            )}

            {showPaymentForm && (
                <Panel className="max-w-[842px]">
                    <h2 className="mb-6 text-title capitalize">Yeni ödeme</h2>
                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="Tarih">
                            <input type="date" value={paymentForm.payment_date} onChange={e => setPaymentForm({ ...paymentForm, payment_date: e.target.value })} className="field" />
                        </Field>
                        <Field label="Tutar (₺)">
                            <input type="number" min="0" step="1" value={paymentForm.amount} onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })} className="field" />
                        </Field>
                        <Field label="Not" optional className="sm:col-span-2">
                            <input type="text" value={paymentForm.notes} onChange={e => setPaymentForm({ ...paymentForm, notes: e.target.value })} placeholder="Örn: Nakit" className="field" />
                        </Field>
                    </div>
                    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                        <Button onClick={handleAddPayment} disabled={paymentSaving || !paymentForm.payment_date || !paymentForm.amount}>
                            {paymentSaving ? 'Kaydediliyor…' : 'Ödemeyi kaydet'}
                        </Button>
                        <LinkButton onClick={() => setShowPaymentForm(false)}>Vazgeç</LinkButton>
                    </div>
                </Panel>
            )}

            <Section title="Kayıtlar">
                {timeline.length === 0 ? (
                    <Empty>Henüz ders ya da ödeme kaydı yok.</Empty>
                ) : (
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th className="hidden sm:table-cell">Tarih</th>
                                <th>Kayıt</th>
                                <th className="num"><span className="sm:hidden">Tutar</span><span className="max-sm:hidden">Ders ücreti</span></th>
                                <th className="num hidden sm:table-cell">Ödeme</th>
                                <th className="act"><span className="sr-only">İşlemler</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {timeline.map((item) => {
                                const isLesson = item._type === 'lesson';
                                const date = formatDate(isLesson ? item.lesson_date : item.payment_date);
                                const detail = isLesson ? item.subject : item.notes;
                                return (
                                    <tr key={`${item._type}_${item.id}`}>
                                        <td className="hidden whitespace-nowrap sm:table-cell">{date}</td>
                                        <td>
                                            <div className="text-ink">{isLesson ? `${item.duration_minutes} dk ders` : 'Ödeme'}</div>
                                            {detail && <div className="text-caption [overflow-wrap:anywhere]">{detail}</div>}
                                            <div className="text-caption sm:hidden">{date}</div>
                                        </td>
                                        <td className="num text-ink">
                                            {isLesson ? lira(item.price) : <span className="text-success-text sm:hidden">{lira(item.amount)}</span>}
                                        </td>
                                        <td className="num hidden text-success-text sm:table-cell">{!isLesson && lira(item.amount)}</td>
                                        <td className="act pl-0!">
                                            <IconButton
                                                icon="trash"
                                                label={isLesson ? 'Dersi sil' : 'Ödemeyi sil'}
                                                onClick={() => isLesson ? handleDeleteLesson(item.id) : handleDeletePayment(item.id)}
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </Section>
        </Page>
    );
}
