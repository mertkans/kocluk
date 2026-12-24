'use client';

import { useState, useEffect } from 'react';
import { Button, Checkbox, Dialog, DialogActions, Field, LinkButton } from '@/components/ui';

const HOURS = Array.from({ length: 16 }, (_, i) => {
  const h = i + 8;
  return { label: `${String(h).padStart(2, '0')}:00`, value: `${String(h).padStart(2, '0')}:00` };
}).concat(
  Array.from({ length: 15 }, (_, i) => {
    const h = i + 8;
    return { label: `${String(h).padStart(2, '0')}:30`, value: `${String(h).padStart(2, '0')}:30` };
  })
).sort((a, b) => a.value.localeCompare(b.value));

function todayLocal() {
  return new Date().toISOString().split('T')[0];
}

export default function HolidayModal({ show, onClose, onSave }) {
  const [form, setForm] = useState({
    label: '',
    lesson_date: todayLocal(),
    all_day: true,
    start_time: '08:00',
    end_time: '23:00',
    is_recurring: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (show) {
      setForm({
        label: '',
        lesson_date: todayLocal(),
        all_day: true,
        start_time: '08:00',
        end_time: '23:00',
        is_recurring: false,
      });
    }
  }, [show]);

  if (!show) return null;

  // end_time'dan duration hesapla
  const timeToMin = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };

  const handleSubmit = async () => {
    if (!form.lesson_date) return;
    if (!form.label.trim()) {
      alert('Lütfen tatil için bir açıklama girin.');
      return;
    }

    const startTime = form.all_day ? '08:00' : form.start_time;
    const endMin = form.all_day ? timeToMin('23:00') : timeToMin(form.end_time);
    const startMin = timeToMin(startTime);

    if (!form.all_day && endMin <= startMin) {
      alert('Bitiş saati, başlangıç saatinden sonra olmalıdır.');
      return;
    }

    const durationMinutes = endMin - startMin;

    setSaving(true);
    await onSave({
      label: form.label.trim(),
      lesson_date: form.lesson_date,
      start_time: startTime,
      duration_minutes: durationMinutes,
      is_recurring: form.is_recurring,
    });
    setSaving(false);
  };

  return (
    <Dialog title="Tatil ekle" onClose={onClose}>
      <div className="space-y-5">
        <Field label="Açıklama">
          <input type="text" value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} placeholder="Örn: Bayram" className="field" />
        </Field>

        <Field label="Tarih">
          <input type="date" value={form.lesson_date} onChange={e => setForm({ ...form, lesson_date: e.target.value })} className="field" />
        </Field>

        <Checkbox
          label="Tüm gün"
          hint="Gün boyunca ders eklenemez."
          checked={form.all_day}
          onChange={e => setForm({ ...form, all_day: e.target.checked })}
        />

        {!form.all_day && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Başlangıç saati">
              <select value={form.start_time} onChange={e => setForm({ ...form, start_time: e.target.value })} className="field">
                {HOURS.map(h => (
                  <option key={h.value} value={h.value}>{h.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Bitiş saati">
              <select value={form.end_time} onChange={e => setForm({ ...form, end_time: e.target.value })} className="field">
                {HOURS.map(h => (
                  <option key={h.value} value={h.value}>{h.label}</option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <Checkbox
          label="Her hafta tekrarla"
          hint="12 hafta boyunca aynı gün kapatılır."
          checked={form.is_recurring}
          onChange={e => setForm({ ...form, is_recurring: e.target.checked })}
        />
      </div>

      <DialogActions>
        <Button onClick={handleSubmit} disabled={saving || !form.label.trim() || !form.lesson_date}>
          {saving ? 'Kaydediliyor…' : 'Tatili ekle'}
        </Button>
        <LinkButton onClick={onClose}>Vazgeç</LinkButton>
      </DialogActions>
    </Dialog>
  );
}
