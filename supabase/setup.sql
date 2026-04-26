-- 1. إنشاء جدول الأقسام الشخصية (Profiles)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  avatar_url TEXT
);

-- 2. تحديث جدول الفيديوهات الحالي (بدون مسح بياناتك السابقة)
-- نضيف فقط الأعمدة الناقصة لنظام الواجهة
ALTER TABLE public.videos 
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS likes INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comments INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS saves INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shares INT DEFAULT 0;

-- 3. تفعيل الأمان للسماح بقراءة الجميع
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;

-- في حال وجود السياسات مسبقاً، استخدمنا IF NOT EXISTS عبر كتلة مجهولة أو فقط تجاهل الخطأ
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'Public profiles are viewable by everyone.'
    ) THEN
        CREATE POLICY "Public profiles are viewable by everyone." ON public.profiles FOR SELECT USING (true);
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'videos' AND policyname = 'Public videos are viewable by everyone.'
    ) THEN
        CREATE POLICY "Public videos are viewable by everyone." ON public.videos FOR SELECT USING (true);
    END IF;
END
$$;

-- 4. إدخال ملفات شخصية وهمية للربط
INSERT INTO public.profiles (id, username, avatar_url)
VALUES 
  ('11111111-1111-1111-1111-111111111111', 'mazen_dev', 'https://i.pravatar.cc/150?u=mazen_dev'),
  ('22222222-2222-2222-2222-222222222222', 'react_ninja', 'https://i.pravatar.cc/150?u=react_ninja')
ON CONFLICT (id) DO NOTHING;

-- تحديث الفيديوهات الحالية لربطها بملف شخصي (حتى يظهر اسم المستخدم بدلاً من مجهول)
UPDATE public.videos 
SET user_id = '11111111-1111-1111-1111-111111111111' 
WHERE user_id IS NULL;
-- 5. ملاحظة: تم إزالة استعلام ضخ الفيديوهات التجريبية لأن بياناتك الأصلية موجودة مسبقاً في الجدول.
-- تأكد فقط من تنفيذ الاستعلامات في الأعلى لضمان إضافة أعمدة التفاعل وربطها بالمستخدم بشكل صحيح.
