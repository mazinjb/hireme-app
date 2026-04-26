-- 1. إضافة أعمدة الموقع لجدول الملفات الشخصية (Profiles)
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_name TEXT;

-- 2. إضافة أعمدة الموقع لجدول الفيديوهات (للمرونة، يمكن أن تظل فارغة وتعتمد على الملف الشخصي)
ALTER TABLE public.videos 
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_name TEXT;

-- 3. تحديث تجريبي لربط المستخدمين بمواقع (للأغراض التجريبية)
UPDATE public.profiles 
SET 
  location_name = 'جدة، حي الروضة',
  latitude = 21.5794,
  longitude = 39.1601
WHERE username = 'mazen_dev';
