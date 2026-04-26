-- 1. جدول التعليقات
CREATE TABLE IF NOT EXISTS public.video_comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  video_id UUID REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. جدول المفضلات (Saves)
CREATE TABLE IF NOT EXISTS public.video_saves (
  video_id UUID REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (video_id, user_id)
);

-- تفعيل الأمان
ALTER TABLE public.video_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_saves ENABLE ROW LEVEL SECURITY;

-- سياسات التعليقات
CREATE POLICY "Comments are viewable by everyone" ON public.video_comments FOR SELECT USING (true);
CREATE POLICY "Users can post their own comments" ON public.video_comments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own comments" ON public.video_comments FOR DELETE USING (auth.uid() = user_id);

-- سياسات المفضلات
CREATE POLICY "Saves are viewable by everyone" ON public.video_saves FOR SELECT USING (true);
CREATE POLICY "Users can insert their own saves" ON public.video_saves FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own saves" ON public.video_saves FOR DELETE USING (auth.uid() = user_id);

-- 3. دالة (RPC) لإضافة تعليق وتحديث العداد
CREATE OR REPLACE FUNCTION add_comment(p_video_id UUID, p_user_id UUID, p_content TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_comment_id UUID;
  v_new_count INT;
BEGIN
  INSERT INTO public.video_comments (video_id, user_id, content)
  VALUES (p_video_id, p_user_id, p_content)
  RETURNING id INTO v_comment_id;

  UPDATE public.videos 
  SET comments = COALESCE(comments, 0) + 1
  WHERE id = p_video_id
  RETURNING comments INTO v_new_count;

  RETURN jsonb_build_object('id', v_comment_id, 'new_count', v_new_count);
END;
$$;

-- 4. دالة (RPC) لتعديل المفضلة (Save) وتحديث العداد
CREATE OR REPLACE FUNCTION toggle_save(p_video_id UUID, p_user_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_save_exists BOOLEAN;
  v_new_count INT;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM public.video_saves
    WHERE video_id = p_video_id AND user_id = p_user_id
  ) INTO v_save_exists;

  IF v_save_exists THEN
    DELETE FROM public.video_saves WHERE video_id = p_video_id AND user_id = p_user_id;
    UPDATE public.videos SET saves = GREATEST(saves - 1, 0) WHERE id = p_video_id RETURNING saves INTO v_new_count;
  ELSE
    INSERT INTO public.video_saves (video_id, user_id) VALUES (p_video_id, p_user_id);
    UPDATE public.videos SET saves = COALESCE(saves, 0) + 1 WHERE id = p_video_id RETURNING saves INTO v_new_count;
  END IF;

  RETURN v_new_count;
END;
$$;
