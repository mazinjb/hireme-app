const { createClient } = require('@supabase/supabase-js');

// استبدل بهذه القيم من ملف .env الخاص بك إذا لم تعمل
const supabaseUrl = 'https://ocfbezjaldobrnpasaqh.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9jZmJlemphbGRvYnJucGFzYXFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5Njc4ODIsImV4cCI6MjA5MTU0Mzg4Mn0.BRHXPjVRr5hckaIHt5gklZFjWXcNVcZRphb4rxwF3ZE';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function testInteractions() {
  console.log("--- بدء اختبار التفاعلات ---");

  try {
    // 1. جلب أول فيديو متاح
    const { data: videos, error: vError } = await supabase.from('videos').select('id').limit(1);
    if (vError || !videos.length) {
      console.error("❌ لم يتم العثور على فيديوهات للاختبار.");
      return;
    }
    const videoId = videos[0].id;
    const userId = '49d6b72f-21a1-49e3-b7f7-1e2772aeab9b'; // مستخدم حقيقي موجود في النظام

    console.log(`اختبار على الفيديو: ${videoId}`);

    // 2. اختبار الإعجاب (Toggle Like)
    console.log("اختبار toggle_like...");
    const { data: likeCount, error: lError } = await supabase.rpc('toggle_like', {
      p_video_id: videoId,
      p_user_id: userId
    });
    if (lError) console.error("❌ خطأ في الإعجاب:", lError.message);
    else console.log("✅ نجح الإعجاب. العداد الجديد:", likeCount);

    // 3. اختبار إضافة تعليق (Add Comment)
    console.log("اختبار add_comment...");
    const { data: commentData, error: cError } = await supabase.rpc('add_comment', {
      p_video_id: videoId,
      p_user_id: userId,
      p_content: "هذا تعليق تجريبي من نظام الاختبار"
    });
    if (cError) console.error("❌ خطأ في التعليق:", cError.message);
    else console.log("✅ نجح التعليق. العداد الجديد:", commentData.new_count);

    // 4. اختبار الحفظ (Toggle Save)
    console.log("اختبار toggle_save...");
    const { data: saveCount, error: sError } = await supabase.rpc('toggle_save', {
      p_video_id: videoId,
      p_user_id: userId
    });
    if (sError) console.error("❌ خطأ في الحفظ:", sError.message);
    else console.log("✅ نجح الحفظ. العداد الجديد:", saveCount);

    console.log("--- تم الانتهاء من الاختبار بنجاح ---");

  } catch (e) {
    console.error("❌ حدث خطأ غير متوقع:", e);
  }
}

testInteractions();
