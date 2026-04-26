-- ========================================
-- إصلاح نظام التعليقات
-- نفّذ هذا الملف في Supabase Dashboard > SQL Editor
-- ========================================

-- 1. تأكد من وجود سياسات الصف الصحيحة لجدول التعليقات
-- حذف السياسات القديمة إن وجدت وإعادة إنشائها
DROP POLICY IF EXISTS "Comments are viewable by everyone" ON public.video_comments;
DROP POLICY IF EXISTS "Users can post their own comments" ON public.video_comments;
DROP POLICY IF EXISTS "Users can delete their own comments" ON public.video_comments;

-- إعادة إنشاء السياسات
CREATE POLICY "Comments are viewable by everyone"
  ON public.video_comments FOR SELECT USING (true);

CREATE POLICY "Users can post their own comments"
  ON public.video_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own comments"
  ON public.video_comments FOR DELETE
  USING (auth.uid() = user_id);

-- 2. دالة لزيادة عداد التعليقات (تُستدعى بعد الإدراج المباشر)
CREATE OR REPLACE FUNCTION increment_comment_count(p_video_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.videos
  SET comments = COALESCE(comments, 0) + 1
  WHERE id = p_video_id;
END;
$$;

-- 3. منح صلاحية استخدام الدالة
GRANT EXECUTE ON FUNCTION increment_comment_count(UUID) TO authenticated;

-- 4. تحقق من أن الـ RPC القديمة add_comment تعمل بشكل صحيح
-- (اختياري - يمكنك تشغيلها لمعرفة حالة الدالة الحالية)
-- SELECT routine_name FROM information_schema.routines WHERE routine_name = 'add_comment';

-- 5. التأكد من تفعيل RLS على جدول التعليقات
ALTER TABLE public.video_comments ENABLE ROW LEVEL SECURITY;

-- ========================================
-- للتحقق: نفّذ هذا الاستعلام لترى السياسات الحالية
-- SELECT policyname, cmd FROM pg_policies WHERE tablename = 'video_comments';
-- ========================================
