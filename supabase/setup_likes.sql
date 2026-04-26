-- 1. إنشاء جدول تتبع الإعجابات
CREATE TABLE IF NOT EXISTS public.video_likes (
  video_id UUID REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (video_id, user_id)
);

-- تفعيل الأمان لجدول الإعجابات
ALTER TABLE public.video_likes ENABLE ROW LEVEL SECURITY;

-- السماح لأي شخص برؤية الإعجابات
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'video_likes' AND policyname = 'Public likes are viewable by everyone.'
    ) THEN
        CREATE POLICY "Public likes are viewable by everyone." ON public.video_likes FOR SELECT USING (true);
    END IF;
END
$$;

-- السماح للمستخدم بإضافة/إزالة الإعجاب الخاص به فقط
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'video_likes' AND policyname = 'Users can insert their own likes.'
    ) THEN
        CREATE POLICY "Users can insert their own likes." ON public.video_likes FOR INSERT WITH CHECK (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'video_likes' AND policyname = 'Users can delete their own likes.'
    ) THEN
        CREATE POLICY "Users can delete their own likes." ON public.video_likes FOR DELETE USING (auth.uid() = user_id);
    END IF;
END
$$;

-- 2. دالة (RPC) لإضافة/إزالة الإعجاب وتحديث العداد بضغطة واحدة
CREATE OR REPLACE FUNCTION toggle_like(p_video_id UUID, p_user_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_like_exists BOOLEAN;
  v_new_count INT;
BEGIN
  -- التحقق مما إذا كان الإعجاب موجوداً
  SELECT EXISTS(
    SELECT 1 FROM public.video_likes
    WHERE video_id = p_video_id AND user_id = p_user_id
  ) INTO v_like_exists;

  IF v_like_exists THEN
    -- إذا كان موجوداً، نقوم بإزالته وتقليل العداد
    DELETE FROM public.video_likes WHERE video_id = p_video_id AND user_id = p_user_id;
    
    UPDATE public.videos 
    SET likes = GREATEST(likes - 1, 0)
    WHERE id = p_video_id
    RETURNING likes INTO v_new_count;
  ELSE
    -- إذا لم يكن موجوداً، نقوم بإضافته وزيادة العداد
    INSERT INTO public.video_likes (video_id, user_id) VALUES (p_video_id, p_user_id);
    
    UPDATE public.videos 
    SET likes = COALESCE(likes, 0) + 1
    WHERE id = p_video_id
    RETURNING likes INTO v_new_count;
  END IF;

  RETURN v_new_count;
END;
$$;

-- 3. تفعيل التحديث الفوري (Real-time) لجدول الفيديوهات
BEGIN;
  DROP PUBLICATION IF EXISTS supabase_realtime;
  CREATE PUBLICATION supabase_realtime;
COMMIT;
ALTER PUBLICATION supabase_realtime ADD TABLE public.videos;
