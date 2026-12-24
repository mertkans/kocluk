'use client';

import { useState, useEffect } from 'react';
import { Button, Checkbox, Choice, Dialog, DialogActions, Field, LinkButton } from '@/components/ui';

const DURATIONS = [
  { label: '30 dk', value: 30 },
  { label: '45 dk', value: 45 },
  { label: '1 saat', value: 60 },
  { label: '1,5 saat', value: 90 },
  { label: '2 saat', value: 120 },
];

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

export default function AgendaModal({ show, onClose, onSave, students, editLesson }) {
  const isEdit = !!editLesson;

  const [form, setForm] = useState({
    student_id: '',
    lesson_type: 'face_to_face',
    lesson_date: todayLocal(),
    start_time: '10:00',
    duration_minutes: 60,
    price: '',
    subject: '',
    is_recurring: false,
  });
  const [applyToFuture, setApplyToFuture] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editLesson) {
      setForm({
        student_id: editLesson.student_id,
        lesson_type: editLesson.lesson_type,
        lesson_date: editLesson.lesson_date,
        start_time: editLesson.start_time?.slice(0, 5) || '10:00',
        duration_minutes: editLesson.duration_minutes,
        price: String(editLesson.price),
        subject: editLesson.subject || '',
        is_recurring: editLesson.is_recurring || false,
      });
      setApplyToFuture(false);
    } else {
      setForm({
        student_id: '',
        lesson_type: 'face_to_face',
        lesson_date: todayLocal(),
        start_time: '10:00',
        duration_minutes: 60,
        price: '',
        subject: '',
        is_recurring: false,
      });
    }
  }, [editLesson, show]);

  const [autoFilled, setAutoFilled] = useState(false);

  useEffect(() => {
    if (show) {
      setAutoFilled(false);
    }
  }, [editLesson, show]);

  // Auto-fill price when student changes
  useEffect(() => {
    if (!isEdit && form.student_id) {
      const s = students.find(st => st.id === form.student_id);
      if (s?.default_lesson_price) {
        setForm(prev => ({ ...prev, price: String(s.default_lesson_price) }));
        setAutoFilled(true);
      } else {
        // Öğrencinin varsayılan fiyatı yoksa alanı temizle
        setForm(prev => ({ ...prev, price: '' }));
        setAutoFilled(false);
      }
    } else if (!isEdit && !form.student_id) {
      setAutoFilled(false);
    }
  }, [form.student_id, isEdit, students]);

  if (!show) return null;

  const handleSubmit = async () => {
    if (!form.student_id || !form.lesson_date || !form.start_time || !form.price) return;
    setSaving(true);
    await onSave({ ...form, price: parseFloat(form.price) }, isEdit ? applyToFuture : false);
    setSaving(false);
  };

  return (
    <Dialog title={isEdit ? 'Dersi düzenle' : 'Yeni ders'} onClose={onClose}>
      <div className="space-y-5">
        <Field label="Öğrenci">
          <select value={form.student_id} onChange={e => setForm({ ...form, student_id: e.target.value })} disabled={isEdit} className="field">
            <option value="">Öğrenci seçin</option>
            {students.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </Field>

        <Choice
          label="Ders tipi"
          value={form.lesson_type}
          onChange={lesson_type => setForm({ ...form, lesson_type })}
          options={[
            { value: 'face_to_face', label: 'Yüz yüze' },
            { value: 'online', label: 'Online' },
          ]}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Tarih">
            <input type="date" value={form.lesson_date} onChange={e => setForm({ ...form, lesson_date: e.target.value })} className="field" />
          </Field>
          <Field label="Saat">
            <select value={form.start_time} onChange={e => setForm({ ...form, start_time: e.target.value })} className="field">
              {HOURS.map(h => (
                <option key={h.value} value={h.value}>{h.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Süre">
            <select value={form.duration_minutes} onChange={e => setForm({ ...form, duration_minutes: Number(e.target.value) })} className="field">
              {DURATIONS.map(d => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Ücret (₺)" hint={autoFilled ? 'Öğrencinin varsayılan ücreti yazıldı, değiştirebilirsiniz.' : undefined}>
            <input
              type="number" min="0" step="1"
              value={form.price}
              onChange={e => {
                setForm({ ...form, price: e.target.value });
                setAutoFilled(false);
              }}
              className="field"
            />
          </Field>
        </div>

        <Field label="Konu" optional>
          <input type="text" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="Örn: Türev" className="field" />
        </Field>

        {!isEdit && (
          <Checkbox
            label="Her hafta tekrarla"
            hint="12 hafta boyunca aynı gün ve saate eklenir."
            checked={form.is_recurring}
            onChange={e => setForm({ ...form, is_recurring: e.target.checked })}
          />
        )}

        {isEdit && editLesson?.is_recurring && (
          <Checkbox
            label="Sonraki haftalara da uygula"
            hint="Değişiklik, bu dersin gelecekteki tüm tekrarlarına uygulanır."
            checked={applyToFuture}
            onChange={e => setApplyToFuture(e.target.checked)}
          />
        )}
      </div>

      <DialogActions>
        <Button onClick={handleSubmit} disabled={saving || !form.student_id || !form.price}>
          {saving ? 'Kaydediliyor…' : isEdit ? 'Değişiklikleri kaydet' : 'Dersi ekle'}
        </Button>
        <LinkButton onClick={onClose}>Vazgeç</LinkButton>
      </DialogActions>
    </Dialog>
  );
}
