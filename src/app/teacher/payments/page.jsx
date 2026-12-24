'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { Empty, Figures, LinkButton, lira, Loading, Page, PageTitle } from '@/components/ui';

export default function PaymentsOverviewPage() {
    const { profile } = useAuth();
    const [rows, setRows] = useState([]);   // her öğrenci için hesaplanmış veri
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (profile) fetchData();
    }, [profile]);

    const fetchData = async () => {
        setLoading(true);

        // Öğrencileri çek
        const { data: students } = await supabase
            .from('users')
            .select('id, name, default_lesson_price')
            .eq('role', 'student')
            .eq('created_by', profile.id)
            .order('name');

        if (!students || students.length === 0) {
            setRows([]);
            setLoading(false);
            return;
        }

        const studentIds = students.map(s => s.id);

        // Tüm ders kayıtlarını çek
        const { data: lessons } = await supabase
            .from('private_lessons')
            .select('student_id, price')
            .eq('teacher_id', profile.id)
            .in('student_id', studentIds);

        // Tüm ödemeleri çek
        const { data: payments } = await supabase
            .from('lesson_payments')
            .select('student_id, amount')
            .eq('teacher_id', profile.id)
            .in('student_id', studentIds);

        // Öğrenci bazlı grupla
        const computed = students.map(student => {
            const studentLessons = (lessons || []).filter(l => l.student_id === student.id);
            const studentPayments = (payments || []).filter(p => p.student_id === student.id);

            const totalCharged = studentLessons.reduce((s, l) => s + Number(l.price), 0);
            const totalPaid = studentPayments.reduce((s, p) => s + Number(p.amount), 0);
            const balance = totalPaid - totalCharged; // negatif = borç, pozitif = alacak
            const lessonCount = studentLessons.length;

            return {
                ...student,
                lessonCount,
                totalCharged,
                totalPaid,
                balance,
            };
        }).sort((a, b) => a.name.localeCompare(b.name, 'tr'));

        setRows(computed);
        setLoading(false);
    };

    if (loading) return <Loading />;

    // Genel toplamlar
    const totalLessons = rows.reduce((s, r) => s + r.lessonCount, 0);
    const totalCharged = rows.reduce((s, r) => s + r.totalCharged, 0);
    const totalPaid = rows.reduce((s, r) => s + r.totalPaid, 0);
    const totalDebt = rows.reduce((s, r) => s + Math.max(0, -r.balance), 0); // sadece borçlar
    const debtorCount = rows.filter(r => r.balance < 0).length;

    return (
        <Page>
            <PageTitle lead="Ders ve ödeme eklemek için öğrencinin adına tıklayın.">Ödemeler</PageTitle>

            {rows.length === 0 ? (
                <Empty action={<LinkButton href="/teacher/students">Öğrenci ekleyin</LinkButton>}>Henüz öğrenciniz yok.</Empty>
            ) : (
                <>
                    <Figures
                        items={[
                            { label: 'Ders', value: totalLessons },
                            { label: 'Toplam ücret', value: lira(totalCharged) },
                            { label: 'Ödenen', value: lira(totalPaid) },
                            {
                                label: debtorCount > 0 ? `Kalan borç (${debtorCount} öğrenci)` : 'Kalan borç',
                                value: lira(totalDebt),
                                color: totalDebt > 0 ? 'text-error-text' : undefined,
                            },
                        ]}
                    />

                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Öğrenci</th>
                                <th className="num hidden sm:table-cell">Ders</th>
                                <th className="num hidden md:table-cell">Toplam ücret</th>
                                <th className="num hidden md:table-cell">Ödenen</th>
                                <th className="num">Durum</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(student => (
                                <tr key={student.id}>
                                    <td>
                                        <Link href={`/teacher/students/${student.id}/lessons`} className="row-name">{student.name}</Link>
                                        <div className="text-caption md:hidden">{student.lessonCount} ders, {lira(student.totalPaid)} ödendi</div>
                                    </td>
                                    <td className="num hidden sm:table-cell">{student.lessonCount}</td>
                                    <td className="num hidden md:table-cell">{lira(student.totalCharged)}</td>
                                    <td className="num hidden md:table-cell">{lira(student.totalPaid)}</td>
                                    <td className="num"><Balance value={student.balance} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )}
        </Page>
    );
}

function Balance({ value }) {
    if (value < 0) return <span className="text-error-text">{lira(-value)} borç</span>;
    if (value > 0) return <span className="text-success-text">{lira(value)} fazla ödeme</span>;
    return 'Borcu yok';
}
