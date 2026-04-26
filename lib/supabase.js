// lib/supabase.js
import 'react-native-url-polyfill/auto'; // ضروري جداً في React Native
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn("⚠️ مفاتيح Supabase غير موجودة! يرجى إضافتها في ملف .env.");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);