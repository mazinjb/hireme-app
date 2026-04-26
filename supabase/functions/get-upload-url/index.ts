import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

serve(async (req: Request) => {
  // 1. معالجة طلبات OPTIONS (Pre-flight request)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 2. جلب مفاتيح Cloudflare من متغيرات البيئة
    const ACCOUNT_ID = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')
    const API_TOKEN = Deno.env.get('CLOUDFLARE_API_TOKEN')

    if (!ACCOUNT_ID || !API_TOKEN) {
      console.error("Missing Cloudflare Secrets");
      return new Response(
        JSON.stringify({ 
          error: 'إعدادات السيرفر غير مكتملة', 
          details: 'تأكد من إضافة CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_API_TOKEN' 
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 3. قراءة البيانات القادمة من تطبيق React
    let maxDuration = 120; // الافتراضي دقيقتين
    let fileName = "video_upload";

    try {
      const body = await req.json();
      if (body.maxDurationSeconds) maxDuration = body.maxDurationSeconds;
      if (body.fileName) fileName = body.fileName;
    } catch (e) {
      // Body فارغ
    }

    console.log(`Requesting upload URL for Account: ${ACCOUNT_ID}, File: ${fileName}`);
    
    // 4. الاتصال بـ Cloudflare للحصول على رابط الرفع المباشر
    const cfResponse = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/stream/direct_upload`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          maxDurationSeconds: maxDuration,
          requireSignedURLs: false,
          meta: {
            name: fileName // إضافة اسم الملف في Cloudflare ليسهل التعرف عليه
          }
        })
      }
    )

    const data = await cfResponse.json();

    if (!cfResponse.ok || !data.success) {
      console.error("Cloudflare API Error:", data);
      return new Response(
        JSON.stringify({ 
          error: 'Cloudflare رفض طلب إنشاء الرابط', 
          details: data.errors?.[0]?.message || 'تأكد من صحة الـ API Token' 
        }),
        { status: cfResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 5. إرجاع النتيجة للتطبيق
    const { uploadURL, uid } = data.result;
    console.log(`Success! Video UID: ${uid}`);

    return new Response(
      JSON.stringify({ uploadURL, uid }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error("Internal Server Error:", error.message);
    return new Response(
      JSON.stringify({ error: 'حدث خطأ داخلي في الدالة', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
