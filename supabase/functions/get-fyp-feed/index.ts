import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

console.log("Hello from get-fyp-feed Edge Function!")

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    )

    const { data, error } = await supabaseClient
      .from('videos')
      .select('*, profiles(*)')
      .order('created_at', { ascending: false })
      .limit(10)

    if (error) throw error

    // Transform data to match React Native expectations
    const formattedData = data.map((v: any) => ({
      id: v.id,
      video_uid: v.video_uid,
      author_id: v.user_id,
      user: v.profiles?.username || 'user_' + (v.user_id?.substring(0,5) || 'anon'),
      avatar: v.profiles?.avatar_url || `https://ui-avatars.com/api/?name=${v.profiles?.username || 'User'}&background=random`,
      description: v.description || v.file_name || '',
      location_name: v.profiles?.location_name || v.location_name || '',
      likes: v.likes || 0,
      comments: v.comments || 0,
      saves: v.saves || 0,
      shares: v.shares || 0
    }));

    return new Response(JSON.stringify({ feed: formattedData }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
