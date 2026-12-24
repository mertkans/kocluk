-- =============================================
-- GÜVENLİK 2: AÇIK YAZILMIŞ ÖĞRENCİ ŞİFRELERİNİ SİL
-- =============================================
-- GERİ ALINAMAZ. Öğrenciler mevcut şifreleriyle girmeye devam eder; yalnız
-- şifrenin okunabilir kopyası silinir. Şifresini unutan öğrenciye sitedeki
-- öğrenci sayfasından "Yeni şifre ver" ile yenisi verilir.

UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data - 'plain_password'
WHERE raw_user_meta_data ? 'plain_password';

-- Kontrol: 0 olmalı
SELECT count(*) AS kalan_acik_sifre FROM auth.users WHERE raw_user_meta_data ? 'plain_password';
