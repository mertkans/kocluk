'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';
import { gradeLabel } from '@/lib/gradeLevel';
import { dayLabel } from '@/components/mistakes';
import { Empty, LoadError, Loading, Page, PageTitle, Section } from '@/components/ui';

export default function TeacherMistakesPage() {
    const [students, setStudents] = useState(null);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await apiFetch('/api/teacher/mistakes');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setStudents(data.students);
            setError(null);
        } catch (err) {
            setError(err.message || 'Defterler yüklenemedi.');
        }
    }, []);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { load(); }, [load]);

    if (error) return <LoadError message={error} onRetry={load} />;
    if (!students) return <Loading>Defterler yükleniyor…</Loading>;

    // Derste çözülecek sorusu olanlar, sonra tekrarını aksatanlar üstte
    const using = students.filter((s) => s.total > 0).sort((a, b) => b.for_lesson - a.for_lesson || b.late - a.late || a.name.localeCompare(b.name, 'tr'));
    const idle = students.filter((s) => s.total === 0);

    return (
        <Page>
            <PageTitle lead="Öğrencilerinizin çözdükleri testlerden ekledikleri sorular ve tekrarları.">Hata Defteri</PageTitle>

            {using.length === 0 && (
                <Empty>Henüz hiçbir öğrenciniz soru eklemedi. Öğrenci, kendi hesabındaki Hata Defterim sayfasından yapamadığı sorunun fotoğrafını ekler.</Empty>
            )}
            {using.length > 0 && (
                <table className="tbl">
                    <thead>
                        <tr>
                            <th>Öğrenci</th>
                            <th className="num">Derste çözülecek</th>
                            <th className="num max-sm:hidden">Bekleyen tekrar</th>
                            <th className="num max-sm:hidden">Soru / öğrenilen</th>
                            <th className="num max-md:hidden">Son tekrar</th>
                        </tr>
                    </thead>
                    <tbody>
                        {using.map((s) => {
                            const late = s.late > 0 && <span className="block text-caption text-error-text">{s.late} tanesi bir haftadır bekliyor</span>;
                            return (
                                <tr key={s.id}>
                                    <td>
                                        <Link href={`/teacher/mistakes/${s.id}`} className="row-name">{s.name}</Link>
                                        <div className="text-caption">{gradeLabel(s.class_level)}</div>
                                        <div className="text-caption sm:hidden">{s.total} soru, {s.learned} öğrenilen, {s.due} bekleyen tekrar{late}</div>
                                    </td>
                                    <td className={`num ${s.for_lesson ? 'font-display text-[18px] text-ink' : ''}`}>{s.for_lesson}</td>
                                    <td className="num max-sm:hidden">{s.due}{late}</td>
                                    <td className="num max-sm:hidden">{s.total} / {s.learned}</td>
                                    <td className="num max-md:hidden">{s.last_reviewed_at ? dayLabel(s.last_reviewed_at) : 'Henüz yok'}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
            {using.length > 0 && idle.length > 0 && (
                <Section title="Henüz soru eklemeyenler">
                    <p>{idle.map((s) => s.name).join(', ')}</p>
                </Section>
            )}
        </Page>
    );
}
