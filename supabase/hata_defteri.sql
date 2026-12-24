-- =============================================
-- HATA DEFTERİ
-- =============================================
-- Öğrencinin çözdüğü testlerden eklediği sorular. Fotoğraf Cloudflare R2'de durur, burada
-- yalnız adı tutulur. Yalnız sunucu (service role) okur ve yazar: RLS açık, kural yok.
-- Yeniden çalıştırılabilir, hiçbir kaydı silmez.

CREATE TABLE IF NOT EXISTS public.mistake_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 60),
  error_type TEXT NOT NULL CHECK (error_type IN ('konu', 'islem', 'okuma', 'sure')),
  topic TEXT CHECK (char_length(topic) <= 80),
  source TEXT CHECK (char_length(source) <= 80),
  correct_answer TEXT CHECK (correct_answer IN ('A', 'B', 'C', 'D', 'E')),
  option_count SMALLINT NOT NULL CHECK (option_count IN (4, 5)),

  -- Öğrenilen sorunun fotoğrafı 30 gün sonra silinir, satır istatistik için kalır
  photo_key TEXT UNIQUE,
  photo_bytes INTEGER NOT NULL DEFAULT 0 CHECK (photo_bytes >= 0),

  -- Üst üste doğru sayısı: 0, 1, 2 iken 3, 10, 30 gün sonra sorulur; 3 olunca öğrenilmiştir
  streak SMALLINT NOT NULL DEFAULT 0 CHECK (streak BETWEEN 0 AND 3),
  next_review DATE,
  learned_at TIMESTAMPTZ,
  review_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  last_correct BOOLEAN,
  last_reviewed_at TIMESTAMPTZ,

  for_lesson BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CHECK ((learned_at IS NULL) = (next_review IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS mistake_questions_student_idx ON public.mistake_questions (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS mistake_questions_photo_cleanup_idx ON public.mistake_questions (learned_at)
  WHERE learned_at IS NOT NULL AND photo_key IS NOT NULL;

ALTER TABLE public.mistake_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mistake_questions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mistake_questions TO service_role;

-- Bütün fotoğrafların toplam boyutu: ücretsiz depolama sınırı aşılmasın diye yüklemeden önce bakılır
CREATE OR REPLACE FUNCTION public.mistake_photo_bytes() RETURNS BIGINT
LANGUAGE SQL STABLE SET search_path = ''
AS $$ SELECT COALESCE(SUM(photo_bytes), 0)::BIGINT FROM public.mistake_questions WHERE photo_key IS NOT NULL; $$;

REVOKE EXECUTE ON FUNCTION public.mistake_photo_bytes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mistake_photo_bytes() TO service_role;
