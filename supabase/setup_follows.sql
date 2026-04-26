-- 1. إنشاء جدول المتابعين
CREATE TABLE IF NOT EXISTS public.followers (
  follower_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  following_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id)
);

-- تفعيل الأمان لجدول المتابعين
ALTER TABLE public.followers ENABLE ROW LEVEL SECURITY;

-- السماح لأي شخص برؤية المتابعين
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'followers' AND policyname = 'Public followers are viewable by everyone.'
    ) THEN
        CREATE POLICY "Public followers are viewable by everyone." ON public.followers FOR SELECT USING (true);
    END IF;
END
$$;

-- السماح للمستخدم بإضافة/إزالة المتابعة الخاصة به فقط
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'followers' AND policyname = 'Users can insert their own follows.'
    ) THEN
        CREATE POLICY "Users can insert their own follows." ON public.followers FOR INSERT WITH CHECK (auth.uid() = follower_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'followers' AND policyname = 'Users can delete their own follows.'
    ) THEN
        CREATE POLICY "Users can delete their own follows." ON public.followers FOR DELETE USING (auth.uid() = follower_id);
    END IF;
END
$$;

-- 2. دالة (RPC) لإضافة/إزالة المتابعة بضغطة واحدة
CREATE OR REPLACE FUNCTION toggle_follow(p_following_id UUID, p_follower_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_follow_exists BOOLEAN;
BEGIN
  -- لا يمكن للمستخدم متابعة نفسه
  IF p_following_id = p_follower_id THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS(
    SELECT 1 FROM public.followers
    WHERE follower_id = p_follower_id AND following_id = p_following_id
  ) INTO v_follow_exists;

  IF v_follow_exists THEN
    -- إذا كان موجوداً، نقوم بإلغائه
    DELETE FROM public.followers WHERE follower_id = p_follower_id AND following_id = p_following_id;
    RETURN FALSE; -- يعني غير متابع الآن
  ELSE
    -- إذا لم يكن موجوداً، نقوم بإضافته
    INSERT INTO public.followers (follower_id, following_id) VALUES (p_follower_id, p_following_id);
    RETURN TRUE; -- يعني متابع الآن
  END IF;
END;
$$;
