-- ========================================
-- مسح جميع البيانات والبداية من جديد
-- ========================================
-- الترتيب مهم جداً لتجنب مشاكل Foreign Keys

TRUNCATE TABLE public.video_likes CASCADE;
TRUNCATE TABLE public.video_comments CASCADE;
TRUNCATE TABLE public.video_saves CASCADE;
TRUNCATE TABLE public.followers CASCADE;
TRUNCATE TABLE public.videos CASCADE;
TRUNCATE TABLE public.profiles CASCADE;

-- التحقق من نجاح المسح
SELECT 
  'profiles' as table_name, COUNT(*) as rows FROM public.profiles
UNION ALL
SELECT 'videos', COUNT(*) FROM public.videos
UNION ALL
SELECT 'video_likes', COUNT(*) FROM public.video_likes
UNION ALL
SELECT 'video_comments', COUNT(*) FROM public.video_comments
UNION ALL
SELECT 'video_saves', COUNT(*) FROM public.video_saves
UNION ALL
SELECT 'followers', COUNT(*) FROM public.followers;
