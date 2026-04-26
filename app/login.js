import React, { useState } from 'react';
import { StyleSheet, View, Text, TextInput, Pressable, Alert, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { supabase } from '../src/lib/supabase';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { makeRedirectUri } from 'expo-auth-session';

// ضروري لاكتمال عملية المصادقة عبر المتصفح
WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function signInWithEmail() {
    if (!email || !password) return Alert.alert('خطأ', 'يرجى إدخال الإيميل وكلمة المرور');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) Alert.alert('خطأ في تسجيل الدخول', error.message);
    else router.back();
    setLoading(false);
  }

  async function signUpWithEmail() {
    if (!email || !password) return Alert.alert('خطأ', 'يرجى إدخال الإيميل وكلمة المرور');
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      Alert.alert('خطأ في التسجيل', error.message);
    } else {
      Alert.alert('نجاح', 'تم إنشاء الحساب بنجاح!');
      router.back();
    }
    setLoading(false);
  }

  async function signInWithGoogle() {
    try {
      const redirectUrl = makeRedirectUri();
      console.log("Redirect URL:", redirectUrl);

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;

      if (data?.url) {
        const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);
        if (result.type === 'success' && result.url) {
          // استخراج التوكن من الرابط العائد من المتصفح
          const hash = result.url.split('#')[1];
          if (hash) {
            const params = hash.split('&').reduce((acc, pair) => {
              const [key, value] = pair.split('=');
              acc[key] = value;
              return acc;
            }, {});
            
            if (params.access_token && params.refresh_token) {
              // حفظ الجلسة في Supabase
              await supabase.auth.setSession({
                access_token: params.access_token,
                refresh_token: params.refresh_token,
              });
            }
          }
          router.back();
        }
      }
    } catch (e) {
      Alert.alert('خطأ في جوجل', e.message);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <Pressable style={styles.closeBtn} onPress={() => router.back()}>
        <Ionicons name="close" size={28} color="#fff" />
      </Pressable>

      <Text style={styles.title}>تسجيل الدخول للتيك توك</Text>
      <Text style={styles.subtitle}>تحتاج إلى حساب لرفع الفيديوهات والتفاعل معها.</Text>

      <View style={styles.form}>
        <TextInput
          style={styles.input}
          placeholder="البريد الإلكتروني"
          placeholderTextColor="#888"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.input}
          placeholder="كلمة المرور"
          placeholderTextColor="#888"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <View style={styles.btnRow}>
          <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={signInWithEmail} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>تسجيل دخول</Text>}
          </Pressable>
          <Pressable style={[styles.secondaryBtn, { flex: 1 }]} onPress={signUpWithEmail} disabled={loading}>
            <Text style={styles.secondaryBtnText}>إنشاء حساب</Text>
          </Pressable>
        </View>

        <View style={styles.divider}>
          <View style={styles.line} />
          <Text style={styles.orText}>أو</Text>
          <View style={styles.line} />
        </View>

        <Pressable style={styles.googleBtn} onPress={signInWithGoogle}>
          <Ionicons name="logo-google" size={20} color="#000" />
          <Text style={styles.googleBtnText}>المتابعة باستخدام Google</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', padding: 20, justifyContent: 'center' },
  closeBtn: { position: 'absolute', top: 50, right: 20, zIndex: 10 },
  title: { color: '#fff', fontSize: 28, fontWeight: 'bold', marginBottom: 10, textAlign: 'center' },
  subtitle: { color: '#aaa', fontSize: 14, marginBottom: 40, textAlign: 'center' },
  form: { gap: 15 },
  input: { backgroundColor: '#111', color: '#fff', padding: 15, borderRadius: 10, borderWidth: 1, borderColor: '#333' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  primaryBtn: { backgroundColor: '#EE1D52', padding: 15, borderRadius: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  secondaryBtn: { backgroundColor: 'transparent', padding: 15, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#EE1D52' },
  secondaryBtnText: { color: '#EE1D52', fontWeight: 'bold', fontSize: 16 },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  line: { flex: 1, height: 1, backgroundColor: '#333' },
  orText: { color: '#888', marginHorizontal: 10 },
  googleBtn: { backgroundColor: '#fff', padding: 15, borderRadius: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  googleBtnText: { color: '#000', fontWeight: 'bold', fontSize: 16 },
});
