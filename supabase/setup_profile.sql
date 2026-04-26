-- ========================================
-- إعداد ميزات الملف الشخصي
-- نفّذ هذا الملف في Supabase Dashboard > SQL Editor
-- ========================================

-- 1. إضافة عمود bio لجدول profiles (إذا لم يكن موجوداً)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bio TEXT;

-- 2. السماح للمستخدم بتعديل ملفه الشخصي
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 3. إنشاء Storage Bucket للصور الشخصية (إذا لم يكن موجوداً)
-- يجب تنفيذه من Dashboard > Storage > New Bucket أو بهذا الأمر:
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- 4. سياسات Storage: السماح للجميع بالقراءة
DROP POLICY IF EXISTS "Avatar images are publicly accessible" ON storage.objects;
CREATE POLICY "Avatar images are publicly accessible"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

-- 5. سياسات Storage: السماح للمستخدم برفع/تحديث صورته فقط
DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;
CREATE POLICY "Users can upload their own avatar"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Users can update their own avatar" ON storage.objects;
CREATE POLICY "Users can update their own avatar"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

-- ========================================
-- للتحقق: تأكد من وجود عمود bio
-- SELECT column_name FROM information_schema.columns
-- WHERE table_name = 'profiles' AND column_name = 'bio';
-- ========================================
