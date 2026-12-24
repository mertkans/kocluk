'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import { Button, Field, Loading, Notice, Page, PageTitle } from '@/components/ui';

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const HOURS = Array.from({ length: 17 }, (_, i) => i + 8); // 8:00 to 24:00

export default function AgendaPage() {
    const { profile } = useAuth();
    const [agenda, setAgenda] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);
    const [mobileDay, setMobileDay] = useState(() => (new Date().getDay() + 6) % 7);

    useEffect(() => {
        if (profile) {
            fetchAgenda();
        }
    }, [profile]);

    const fetchAgenda = async () => {
        try {
            const { data, error } = await supabase
                .from('student_agendas')
                .select('data')
                .eq('student_id', profile.id)
                .single();

            if (error && error.code !== 'PGRST116') { // PGRST116 is "no rows found"
                throw error;
            }

            if (data) {
                setAgenda(data.data || {});
            }
        } catch (err) {
            console.error('Ajanda yüklenirken hata:', err);
            // Fallback to localStorage for development/testing if table not ready
            const localData = localStorage.getItem(`agenda_${profile.id}`);
            if (localData) setAgenda(JSON.parse(localData));
        } finally {
            setLoading(false);
        }
    };

    const saveAgenda = async (newAgenda) => {
        setSaving(true);
        setMessage(null);
        try {
            const { error } = await supabase
                .from('student_agendas')
                .upsert({
                    student_id: profile.id,
                    data: newAgenda,
                    updated_at: new Date().toISOString()
                });

            if (error) throw error;
            setMessage({ type: 'success', text: 'Planınız kaydedildi.' });
        } catch (err) {
            console.error('Ajanda kaydedilirken hata:', err);
            localStorage.setItem(`agenda_${profile.id}`, JSON.stringify(newAgenda));
            setMessage({ type: 'info', text: 'Sunucuya ulaşılamadı. Planınız şimdilik yalnız bu cihaza kaydedildi.' });
        } finally {
            setSaving(false);
        }
    };

    const handleCellChange = (day, hour, value) => {
        const key = `${day}-${hour}`;
        const newAgenda = { ...agenda, [key]: value };
        setAgenda(newAgenda);
    };

    const handleCellKeyDown = (dayIndex, hour, event) => {
        if (event.key !== 'Enter' || event.shiftKey) return;

        event.preventDefault();

        const nextHour = hour + 1;
        if (nextHour > 24) return;

        const nextCell = document.querySelector(
            `textarea[data-day="${dayIndex}"][data-hour="${nextHour}"]`
        );

        if (nextCell) {
            nextCell.focus();
        }
    };

    const filledSlots = Object.values(agenda).filter((value) => (value || '').trim().length > 0).length;

    if (loading) return <Loading />;

    const dayClass = (dayIndex) => (dayIndex === mobileDay ? '' : 'hidden lg:table-cell');

    return (
        <Page>
            <PageTitle
                lead="Haftalık çalışma planınızı saat saat yazın. Enter tuşu bir sonraki saate geçer."
                actions={
                    <>
                        <span>{filledSlots > 0 ? `${filledSlots} saat dolu` : 'Plan boş'}</span>
                        <Button onClick={() => saveAgenda(agenda)} disabled={saving}>{saving ? 'Kaydediliyor…' : 'Planı kaydet'}</Button>
                    </>
                }
            >
                Ajandam
            </PageTitle>

            {message && <Notice tone={message.type}>{message.text}</Notice>}

            <div>
                <div className="mb-4 lg:hidden">
                    <Field label="Gün">
                        <select value={mobileDay} onChange={(e) => setMobileDay(Number(e.target.value))} className="field">
                            {DAYS.map((day, i) => <option key={day} value={i}>{day}</option>)}
                        </select>
                    </Field>
                </div>

                <table className="w-full table-fixed border-collapse bg-surface-raised">
                    <thead>
                        <tr className="border-b border-ink">
                            <th className="w-[68px] p-2 text-left text-caption font-normal">Saat</th>
                            {DAYS.map((day, dayIndex) => (
                                <th key={day} className={`p-2 text-left font-display text-[16px] font-normal text-ink ${dayClass(dayIndex)}`}>{day}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {HOURS.map((hour) => (
                            <tr key={hour} className="border-b border-border last:border-b-0">
                                <th className="p-2 text-left align-top text-caption font-normal tabular-nums">{hour.toString().padStart(2, '0')}:00</th>
                                {DAYS.map((day, dayIndex) => {
                                    const key = `${dayIndex}-${hour}`;
                                    const hasValue = (agenda[key] || '').trim().length > 0;
                                    return (
                                        <td key={day} className={`border-l border-border p-0 align-top ${dayClass(dayIndex)}`}>
                                            <textarea
                                                rows={1}
                                                aria-label={`${day}, saat ${hour}:00`}
                                                data-day={dayIndex}
                                                data-hour={hour}
                                                value={agenda[key] || ''}
                                                onChange={(e) => handleCellChange(dayIndex, hour, e.target.value)}
                                                onKeyDown={(e) => handleCellKeyDown(dayIndex, hour, e)}
                                                className={`block min-h-11 w-full resize-none field-sizing-content px-2 py-2.5 text-[16px] leading-6 text-ink focus-visible:outline-offset-[-2px] ${hasValue ? 'bg-cream' : ''}`}
                                            />
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Page>
    );
}
