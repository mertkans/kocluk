'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import AgendaModal from '@/components/AgendaModal';
import HolidayModal from '@/components/HolidayModal';
import { Button, Dialog, DialogActions, IconButton, LinkButton, lira, Loading, Page, PageTitle } from '@/components/ui';

function getWeekDays(baseDate) {
  const days = [];
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 7; i++) {
    const day = new Date(d);
    day.setDate(d.getDate() + i);
    days.push(day);
  }
  return days;
}

function fmtDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isToday(d) {
  return fmtDate(d) === fmtDate(new Date());
}

function isPast(d) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}

const DAY_FULL = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export default function AgendaPage() {
  const { profile } = useAuth();
  const [weekStart, setWeekStart] = useState(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0); return d;
  });
  const [lessons, setLessons] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editLesson, setEditLesson] = useState(null);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [deleteConfirmLesson, setDeleteConfirmLesson] = useState(null);

  const days = getWeekDays(weekStart);

  const fetchStudents = useCallback(async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('users')
      .select('id, name, default_lesson_price')
      .eq('role', 'student')
      .eq('created_by', profile.id)
      .order('name');
    setStudents(data || []);
  }, [profile]);

  const fetchLessons = useCallback(async () => {
    if (!profile) return;
    const startStr = fmtDate(days[0]);
    const endStr = fmtDate(days[6]);
    const { data } = await supabase
      .from('scheduled_lessons')
      .select('*, student:users!scheduled_lessons_student_id_fkey(name)')
      .eq('teacher_id', profile.id)
      .gte('lesson_date', startStr)
      .lte('lesson_date', endStr)
      .order('start_time');
    setLessons(data || []);
  }, [profile, days[0]?.getTime()]);

  useEffect(() => {
    if (profile) {
      setLoading(true);
      Promise.all([fetchStudents(), fetchLessons()]).then(() => setLoading(false));
    }
  }, [profile, weekStart]);

  const navigateWeek = (dir) => {
    setWeekStart(prev => {
      const d = new Date(prev);
      d.setDate(d.getDate() + dir * 7);
      return d;
    });
  };

  const goToday = () => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    setWeekStart(d);
  };

  // ---- CRUD ----
  const handleSave = async (form, applyToFuture) => {
    const timeToMin = (t) => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    };

    const newStart = timeToMin(form.start_time);
    const newEnd = newStart + form.duration_minutes;

    // Çakışma kontrolü için tarihleri belirle
    const weeksCount = !editLesson && form.is_recurring ? 12 : 1;
    const targetDates = [];
    for (let w = 0; w < weeksCount; w++) {
      const d = new Date(form.lesson_date + 'T12:00:00');
      d.setDate(d.getDate() + w * 7);
      targetDates.push(fmtDate(d));
    }

    // Bu tarihlerdeki mevcut kayıtları çek (iptal edilmemiş dersler + tatiller)
    const { data: existing, error: checkError } = await supabase
      .from('scheduled_lessons')
      .select('id, lesson_date, start_time, duration_minutes, lesson_type, label, student:users!scheduled_lessons_student_id_fkey(name)')
      .eq('teacher_id', profile.id)
      .in('lesson_date', targetDates)
      .neq('status', 'cancelled');

    if (checkError) {
      console.error('Overlap check error:', checkError);
      alert('Çakışma kontrolü sırasında bir hata oluştu: ' + checkError.message);
      return;
    }

    // Çakışma var mı bak
    for (const date of targetDates) {
      const sameDayItems = existing?.filter(l => l.lesson_date === date && l.id !== editLesson?.id) || [];
      for (const ex of sameDayItems) {
        const exStart = timeToMin(ex.start_time);
        const exEnd = exStart + ex.duration_minutes;

        if (newStart < exEnd && exStart < newEnd) {
          const isHoliday = ex.lesson_type === 'holiday';
          const name = isHoliday ? (ex.label || 'Tatil') : (ex.student?.name || 'başka bir ders');
          alert(`Bu saat dolu: ${date} tarihinde ${ex.start_time.slice(0, 5)} saatinde "${name}" var.\n\nLütfen saati ya da süreyi değiştirin.`);
          return;
        }
      }
    }

    if (editLesson) {
      // UPDATE
      const updates = {
        lesson_type: form.lesson_type,
        lesson_date: form.lesson_date,
        start_time: form.start_time,
        duration_minutes: form.duration_minutes,
        price: form.price,
        subject: form.subject || null,
      };

      if (applyToFuture && editLesson.recurring_group_id) {
        await supabase
          .from('scheduled_lessons')
          .update(updates)
          .eq('recurring_group_id', editLesson.recurring_group_id)
          .gte('lesson_date', editLesson.lesson_date)
          .eq('status', 'scheduled');
      } else {
        await supabase.from('scheduled_lessons').update(updates).eq('id', editLesson.id);
      }
    } else {
      // INSERT
      const groupId = form.is_recurring ? crypto.randomUUID() : null;
      const rows = [];
      
      for (let w = 0; w < weeksCount; w++) {
        rows.push({
          teacher_id: profile.id,
          student_id: form.student_id,
          lesson_date: targetDates[w],
          start_time: form.start_time,
          duration_minutes: form.duration_minutes,
          lesson_type: form.lesson_type,
          subject: form.subject || null,
          price: form.price,
          is_recurring: form.is_recurring,
          recurring_group_id: groupId,
          status: 'scheduled',
        });
      }
      await supabase.from('scheduled_lessons').insert(rows);
    }

    setShowModal(false);
    setEditLesson(null);
    await fetchLessons();
  };

  const handleStatus = async (lesson, newStatus) => {
    await supabase.from('scheduled_lessons').update({ status: newStatus }).eq('id', lesson.id);

    if (newStatus === 'completed') {
      await supabase.from('private_lessons').insert([{
        teacher_id: profile.id,
        student_id: lesson.student_id,
        lesson_date: lesson.lesson_date,
        duration_minutes: lesson.duration_minutes,
        subject: lesson.subject || null,
        price: lesson.price,
      }]);
    }
    await fetchLessons();
  };

  const handleDelete = (lesson) => {
    if (lesson.is_recurring && lesson.recurring_group_id) {
      // Tekrar eden kayıt — özel diyalog göster
      setDeleteConfirmLesson(lesson);
    } else {
      // Tek seferlik kayıt — basit onay
      if (!confirm('Bu kaydı silmek istediğinizden emin misiniz?')) return;
      supabase.from('scheduled_lessons').delete().eq('id', lesson.id).then(() => fetchLessons());
    }
  };

  const executeDelete = async (mode) => {
    const lesson = deleteConfirmLesson;
    setDeleteConfirmLesson(null);
    if (!lesson) return;

    if (mode === 'single') {
      await supabase.from('scheduled_lessons').delete().eq('id', lesson.id);
    } else if (mode === 'future') {
      await supabase
        .from('scheduled_lessons')
        .delete()
        .eq('recurring_group_id', lesson.recurring_group_id)
        .gte('lesson_date', lesson.lesson_date);
    }
    await fetchLessons();
  };

  const handleSaveHoliday = async (form) => {
    const timeToMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const newStart = timeToMin(form.start_time);
    const newEnd = newStart + form.duration_minutes;
    const weeksCount = form.is_recurring ? 12 : 1;
    const targetDates = [];
    for (let w = 0; w < weeksCount; w++) {
      const d = new Date(form.lesson_date + 'T12:00:00');
      d.setDate(d.getDate() + w * 7);
      targetDates.push(fmtDate(d));
    }

    // Tatil saatlerindeki ders çakışmalarını kontrol et ve uyar (ama engelleme)
    const { data: existing } = await supabase
      .from('scheduled_lessons')
      .select('id, lesson_date, start_time, duration_minutes, lesson_type, student:users!scheduled_lessons_student_id_fkey(name)')
      .eq('teacher_id', profile.id)
      .in('lesson_date', targetDates)
      .neq('status', 'cancelled')
      .neq('lesson_type', 'holiday');

    for (const date of targetDates) {
      const sameDayLessons = existing?.filter(l => l.lesson_date === date) || [];
      for (const ex of sameDayLessons) {
        const exStart = timeToMin(ex.start_time);
        const exEnd = exStart + ex.duration_minutes;
        if (newStart < exEnd && exStart < newEnd) {
          const ok = confirm(`${date} tarihinde ${ex.start_time.slice(0,5)} saatinde "${ex.student?.name}" dersi var ve bu tatille çakışıyor.\n\nYine de tatil eklensin mi?`);
          if (!ok) return;
          break;
        }
      }
    }

    const groupId = form.is_recurring ? crypto.randomUUID() : null;
    const rows = targetDates.map(date => ({
      teacher_id: profile.id,
      student_id: null,
      lesson_date: date,
      start_time: form.start_time,
      duration_minutes: form.duration_minutes,
      lesson_type: 'holiday',
      label: form.label,
      subject: null,
      price: 0,
      is_recurring: form.is_recurring,
      recurring_group_id: groupId,
      status: 'scheduled',
    }));
    await supabase.from('scheduled_lessons').insert(rows);
    setShowHolidayModal(false);
    await fetchLessons();
  };

  const openEdit = (lesson) => {
    setEditLesson(lesson);
    setShowModal(true);
  };

  const openNew = () => {
    setEditLesson(null);
    setShowModal(true);
  };

  // Group lessons by date
  const lessonsByDate = {};
  lessons.forEach(l => {
    if (!lessonsByDate[l.lesson_date]) lessonsByDate[l.lesson_date] = [];
    lessonsByDate[l.lesson_date].push(l);
  });

  const renderItem = (lesson) =>
    lesson.lesson_type === 'holiday'
      ? <HolidayBlock key={lesson.id} lesson={lesson} onDelete={handleDelete} />
      : <LessonBlock key={lesson.id} lesson={lesson} onEdit={() => openEdit(lesson)} onStatus={handleStatus} onDelete={handleDelete} />;

  return (
    <Page>
      <PageTitle
        actions={
          <>
            <LinkButton onClick={() => setShowHolidayModal(true)}>Tatil ekle</LinkButton>
            <Button onClick={openNew}>Ders ekle</Button>
          </>
        }
      >
        Ajanda
      </PageTitle>

      <div>
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <div className="-ml-2.5 flex">
            <IconButton icon="left" label="Önceki 7 gün" size={24} onClick={() => navigateWeek(-1)} />
            <IconButton icon="right" label="Sonraki 7 gün" size={24} onClick={() => navigateWeek(1)} />
          </div>
          <h2 className="text-title-sm">
            {days[0].getDate()} {MONTH_NAMES[days[0].getMonth()]} – {days[6].getDate()} {MONTH_NAMES[days[6].getMonth()]} {days[6].getFullYear()}
          </h2>
          {!isToday(days[0]) && <LinkButton onClick={goToday}>Bugüne dön</LinkButton>}
        </div>

        {loading ? (
          <Loading />
        ) : (
          <div className="bg-surface-raised lg:grid lg:grid-cols-7">
            {days.map(day => {
              const dateStr = fmtDate(day);
              const dayLessons = lessonsByDate[dateStr] || [];
              const today = isToday(day);

              return (
                <section
                  key={dateStr}
                  className="flex gap-4 border-b border-border p-4 last:border-b-0 lg:min-h-[320px] lg:flex-col lg:gap-3 lg:border-r lg:border-b-0 lg:p-3 lg:last:border-r-0"
                >
                  <h3 className={`w-[88px] shrink-0 lg:w-auto ${isPast(day) ? 'text-muted' : ''}`}>
                    <span className="block text-title">{day.getDate()}</span>
                    <span className="block font-body text-body font-normal">{DAY_FULL[day.getDay()]}</span>
                    {today && <span className="mt-1 inline-block bg-ink px-2 font-body text-caption font-normal text-on-brand">Bugün</span>}
                  </h3>
                  <div className="min-w-0 flex-1 space-y-2">
                    {dayLessons.length === 0
                      ? <p className="text-caption text-muted">Ders yok</p>
                      : dayLessons.map(renderItem)}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      <AgendaModal
        show={showModal}
        onClose={() => { setShowModal(false); setEditLesson(null); }}
        onSave={handleSave}
        students={students}
        editLesson={editLesson}
      />

      <HolidayModal
        show={showHolidayModal}
        onClose={() => setShowHolidayModal(false)}
        onSave={handleSaveHoliday}
      />

      <RecurringDeleteDialog
        lesson={deleteConfirmLesson}
        onClose={() => setDeleteConfirmLesson(null)}
        onConfirm={executeDelete}
      />
    </Page>
  );
}

function RecurringDeleteDialog({ lesson, onClose, onConfirm }) {
  if (!lesson) return null;
  const name = lesson.lesson_type === 'holiday' ? (lesson.label || 'Tatil') : `${lesson.student?.name || 'Öğrenci'} dersi`;

  return (
    <Dialog title="Tekrar eden kaydı sil" onClose={onClose}>
      <p><strong className="text-ink">{name}</strong> her hafta tekrar ediyor. Hangilerini silelim?</p>
      <ul className="mt-6 divide-y divide-border border-y border-border">
        <li className="py-4">
          <LinkButton onClick={() => onConfirm('single')}>Yalnız bu tarihi sil</LinkButton>
          <p className="text-caption">Diğer haftalar yerinde kalır.</p>
        </li>
        <li className="py-4">
          <LinkButton onClick={() => onConfirm('future')}>Bu ve sonraki tarihleri sil</LinkButton>
          <p className="text-caption">Bu tarih dahil, gelecekteki tüm tekrarlar silinir.</p>
        </li>
      </ul>
      <DialogActions>
        <LinkButton onClick={onClose}>Vazgeç</LinkButton>
      </DialogActions>
    </Dialog>
  );
}

function timeRange(lesson) {
  const [h, m] = lesson.start_time.slice(0, 5).split(':').map(Number);
  const end = h * 60 + m + lesson.duration_minutes;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}–${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`;
}

function HolidayBlock({ lesson, onDelete }) {
  return (
    <div className="border border-dashed border-subtle p-3">
      <p className="font-display text-ink [overflow-wrap:anywhere]">{lesson.label || 'Tatil'}</p>
      <p className="text-caption">Tatil, {lesson.duration_minutes >= 900 ? 'tüm gün' : timeRange(lesson)}</p>
      <div className="mt-1 -mb-1 -ml-2">
        <IconButton icon="trash" label="Tatili sil" onClick={() => onDelete(lesson)} className="h-9 w-9" />
      </div>
    </div>
  );
}

function LessonBlock({ lesson, onEdit, onStatus, onDelete }) {
  const isCancelled = lesson.status === 'cancelled';
  const isScheduled = lesson.status === 'scheduled';

  return (
    <div className={`p-3 ${isScheduled ? 'bg-cream' : 'border border-border-strong'}`}>
      <p className={`text-caption tabular-nums ${isCancelled ? 'line-through' : 'text-ink'}`}>{timeRange(lesson)}</p>
      <p className={`font-display [overflow-wrap:anywhere] ${isCancelled ? 'text-body line-through' : 'text-ink'}`}>{lesson.student?.name || 'Öğrenci silinmiş'}</p>
      <p className="text-caption [overflow-wrap:anywhere]">
        {lesson.lesson_type === 'online' ? 'Online' : 'Yüz yüze'}, {lira(lesson.price)}
        {lesson.subject && <><br />{lesson.subject}</>}
      </p>
      {lesson.status === 'completed' && <p className="text-caption text-success-text">Yapıldı</p>}
      {isCancelled && <p className="text-caption text-error-text">İptal edildi</p>}

      {(isScheduled || isCancelled) && (
        <div className="mt-1 -mb-1 -ml-2 flex">
          {isScheduled && (
            <>
              <IconButton icon="check" label="Ders yapıldı" onClick={() => onStatus(lesson, 'completed')} className="h-9 w-9 hover:bg-surface-raised" />
              <IconButton icon="close" label="Dersi iptal et" onClick={() => onStatus(lesson, 'cancelled')} className="h-9 w-9 hover:bg-surface-raised" />
              <IconButton icon="edit" label="Dersi düzenle" onClick={onEdit} className="h-9 w-9 hover:bg-surface-raised" />
            </>
          )}
          <IconButton icon="trash" label="Dersi sil" onClick={() => onDelete(lesson)} className="h-9 w-9 hover:bg-surface-raised" />
        </div>
      )}
    </div>
  );
}
