-- 1. إضافة أعمدة الموقع الجغرافي لجدول الفيديوهات
ALTER TABLE public.videos 
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_name TEXT;

-- 2. دالة لجلب الفيديوهات القريبة (اختياري لاحقاً للفلترة)
-- يمكن استخدام ملحق PostGIS إذا كان مفعلاً، ولكن حالياً سنستخدم الحسابات البسيطة.

-- 3. تحديث الفيديوهات القديمة بقيمة افتراضية (اختياري)
UPDATE public.videos 
SET location_name = 'جدة، المملكة العربية السعودية'
WHERE location_name IS NULL;
