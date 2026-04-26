import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, Image, FlatList, Pressable,
  ActivityIndicator, Dimensions, TextInput, Modal,
  TouchableOpacity, Alert, StatusBar, Animated, DeviceEventEmitter
} from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { useRouter, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';

const { width } = Dimensions.get('window');
const GRID_SIZE   = (width - 3) / 3; // 3 columns with 1.5px gaps

// ─── رفع الصورة إلى Supabase Storage ─────────────────────────────────────────
async function uploadAvatarToStorage(userId, uri, mimeType) {
  const ext      = mimeType?.includes('png') ? 'png' : 'jpg';
  const path     = `avatars/${userId}.${ext}`;
  const fileType = mimeType || 'image/jpeg';

  // تحويل URI المحلي إلى Blob عبر fetch (يعمل في React Native بدون atob)
  const response = await fetch(uri);
  const blob     = await response.blob();

  const { error } = await supabase.storage
    .from('avatars')
    .upload(path, blob, { contentType: fileType, upsert: true });

  if (error) throw error;

  const { data: { publicUrl } } = supabase.storage
    .from('avatars')
    .getPublicUrl(path);

  return publicUrl;
}

// ─── مكوّن فيديو في الشبكة ────────────────────────────────────────────────────
const VideoGridItem = ({ item, onPress }) => (
  <Pressable style={styles.gridItem} onPress={() => onPress(item)}>
    <Image
      source={{ uri: `https://customer-xizyh9rxmtxm3e72.cloudflarestream.com/${item.video_uid}/thumbnails/thumbnail.jpg?time=1s&height=400` }}
      style={styles.gridImage}
      resizeMode="cover"
    />
    <View style={styles.gridOverlay}>
      <Ionicons name="play" size={12} color="#fff" />
      <Text style={styles.gridLikes}>{item.likes || 0}</Text>
    </View>
  </Pressable>
);

// ─── الشاشة الرئيسية ──────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const router   = useRouter();
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const [session,   setSession]   = useState(null);
  const [profile,   setProfile]   = useState(null);
  const [videos,    setVideos]    = useState([]);
  const [stats,     setStats]     = useState({ followers: 0, following: 0 });
  const [loading,   setLoading]   = useState(true);

  // حالة تعديل الملف الشخصي
  const [editVisible,   setEditVisible]   = useState(false);
  const [editUsername,  setEditUsername]  = useState('');
  const [editBio,       setEditBio]       = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // ── جلب البيانات ─────────────────────────────────────────────────────────────
  const fetchProfileData = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      setSession(session);
      if (!session) { setLoading(false); return; }

      const uid = session.user.id;

      const [profileRes, videosRes, followersRes, followingRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).single(),
        supabase.from('videos').select('id, video_uid, likes, created_at').eq('user_id', uid).order('created_at', { ascending: false }),
        supabase.from('followers').select('id', { count: 'exact', head: true }).eq('following_id', uid),
        supabase.from('followers').select('id', { count: 'exact', head: true }).eq('follower_id', uid),
      ]);

      if (profileRes.data) {
        setProfile(profileRes.data);
        setEditUsername(profileRes.data.username || '');
        setEditBio(profileRes.data.bio || '');
      }
      if (videosRes.data) setVideos(videosRes.data);
      setStats({
        followers: followersRes.count || 0,
        following: followingRes.count || 0,
      });

      // تأثير fade in
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    } catch (e) {
      console.warn('fetchProfileData error:', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    // إيقاف الفيديو عند الدخول لهذا التبويب
    DeviceEventEmitter.emit('tabFocusChanged', true);
    setLoading(true);
    fadeAnim.setValue(0);
    fetchProfileData();

    return () => {
      // استئناف الفيديو عند المغادرة
      DeviceEventEmitter.emit('tabFocusChanged', false);
    };
  }, [fetchProfileData]));

  // ── اختيار صورة من المعرض ────────────────────────────────────────────────────
  const handlePickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('صلاحية مطلوبة', 'يحتاج التطبيق للوصول إلى معرض الصور.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];

    setUploadingAvatar(true);
    try {
      let publicUrl;
      try {
        // محاولة رفع إلى Supabase Storage
        publicUrl = await uploadAvatarToStorage(session.user.id, asset.uri, asset.mimeType);
      } catch (storageError) {
        // إذا فشل Storage (bucket غير موجود)، استخدم UI Avatars كبديل
        console.warn('Storage upload failed, using local URI:', storageError.message);
        publicUrl = asset.uri;
      }

      // تحديث قاعدة البيانات
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', session.user.id);

      if (error) throw error;
      setProfile(prev => ({ ...prev, avatar_url: publicUrl }));
      Alert.alert('تم', 'تم تحديث صورة الملف الشخصي بنجاح ✅');
    } catch (e) {
      console.error('Avatar upload error:', e.message);
      Alert.alert('خطأ', 'تعذر تحديث الصورة: ' + e.message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  // ── حفظ بيانات الملف الشخصي ──────────────────────────────────────────────────
  const handleSaveProfile = async () => {
    if (!editUsername.trim()) {
      Alert.alert('تنبيه', 'اسم المستخدم لا يمكن أن يكون فارغاً.');
      return;
    }
    setSavingProfile(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ username: editUsername.trim(), bio: editBio.trim() })
        .eq('id', session.user.id);

      if (error) throw error;
      setProfile(prev => ({ ...prev, username: editUsername.trim(), bio: editBio.trim() }));
      setEditVisible(false);
      Alert.alert('تم', 'تم تحديث معلوماتك بنجاح ✅');
    } catch (e) {
      Alert.alert('خطأ', e.message?.includes('unique') ? 'اسم المستخدم مستخدم مسبقاً.' : e.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setVideos([]);
  };

  // ─────────────────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#EE1D52" />
      </View>
    );
  }

  if (!session) {
    return (
      <View style={styles.guestContainer}>
        <Ionicons name="person-circle-outline" size={90} color="#333" />
        <Text style={styles.guestTitle}>مرحباً بك!</Text>
        <Text style={styles.guestText}>سجّل دخولك لرؤية وتعديل ملفك الشخصي</Text>
        <Pressable style={styles.loginBtn} onPress={() => router.push('/login')}>
          <Text style={styles.loginBtnText}>تسجيل الدخول</Text>
        </Pressable>
      </View>
    );
  }

  const avatarUri = profile?.avatar_url ||
    `https://ui-avatars.com/api/?name=${profile?.username || 'U'}&background=EE1D52&color=fff&size=200`;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* ─── Header ──────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>معلوماتي</Text>
        <Pressable onPress={handleSignOut} style={styles.iconBtn}>
          <Ionicons name="log-out-outline" size={22} color="#fff" />
        </Pressable>
      </View>

      <Animated.ScrollView style={{ opacity: fadeAnim }} showsVerticalScrollIndicator={false}>

        {/* ─── قسم المعلومات ────────────────────────────────────────────── */}
        <View style={styles.profileSection}>

          {/* صورة الملف الشخصي */}
          <TouchableOpacity style={styles.avatarWrapper} onPress={handlePickAvatar} disabled={uploadingAvatar}>
            <Image source={{ uri: avatarUri }} style={styles.avatar} />
            <View style={styles.cameraOverlay}>
              {uploadingAvatar
                ? <ActivityIndicator size="small" color="#fff" />
                : <Ionicons name="camera" size={18} color="#fff" />
              }
            </View>
          </TouchableOpacity>

          {/* الاسم والبيو */}
          <Text style={styles.username}>@{profile?.username || 'user'}</Text>
          {profile?.bio ? (
            <Text style={styles.bio}>{profile.bio}</Text>
          ) : (
            <Text style={styles.bioPlaceholder}>أضف نبذة عنك...</Text>
          )}

          {/* زر التعديل */}
          <Pressable style={styles.editBtn} onPress={() => setEditVisible(true)}>
            <Ionicons name="create-outline" size={16} color="#000" />
            <Text style={styles.editBtnText}>تعديل الملف الشخصي</Text>
          </Pressable>

          {/* الإحصائيات */}
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{videos.length}</Text>
              <Text style={styles.statLabel}>فيديو</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{stats.followers}</Text>
              <Text style={styles.statLabel}>متابع</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{stats.following}</Text>
              <Text style={styles.statLabel}>يتابع</Text>
            </View>
          </View>
        </View>

        {/* ─── شبكة الفيديوهات ──────────────────────────────────────────── */}
        <View style={styles.gridHeader}>
          <Ionicons name="grid" size={18} color="#fff" />
          <Text style={styles.gridHeaderText}>فيديوهاتي</Text>
        </View>

        {videos.length === 0 ? (
          <View style={styles.emptyGrid}>
            <Ionicons name="videocam-outline" size={60} color="#333" />
            <Text style={styles.emptyText}>لم تقم برفع أي فيديوهات بعد</Text>
            <Pressable style={styles.uploadHintBtn} onPress={() => router.push('/')}>
              <Text style={styles.uploadHintText}>ارفع أول فيديو</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.grid}>
            {videos.map(item => (
              <VideoGridItem
                key={item.id}
                item={item}
                onPress={() => {
                  DeviceEventEmitter.emit('navigateToVideo', item.id);
                  router.push('/');
                }}
              />
            ))}
          </View>
        )}

        <View style={{ height: 100 }} />
      </Animated.ScrollView>

      {/* ─── Modal تعديل الملف الشخصي ────────────────────────────────────── */}
      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={() => setEditVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setEditVisible(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>تعديل الملف الشخصي</Text>

            <Text style={styles.fieldLabel}>اسم المستخدم</Text>
            <TextInput
              style={styles.fieldInput}
              value={editUsername}
              onChangeText={setEditUsername}
              placeholder="أدخل اسم المستخدم"
              placeholderTextColor="#555"
              autoCapitalize="none"
              maxLength={30}
            />

            <Text style={styles.fieldLabel}>نبذة عنك</Text>
            <TextInput
              style={[styles.fieldInput, styles.fieldInputMulti]}
              value={editBio}
              onChangeText={setEditBio}
              placeholder="أخبرنا عن نفسك..."
              placeholderTextColor="#555"
              multiline
              maxLength={150}
              textAlignVertical="top"
            />
            <Text style={styles.charCount}>{editBio.length}/150</Text>

            <View style={styles.modalButtons}>
              <Pressable style={styles.cancelBtn} onPress={() => setEditVisible(false)}>
                <Text style={styles.cancelBtnText}>إلغاء</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handleSaveProfile} disabled={savingProfile}>
                {savingProfile
                  ? <ActivityIndicator size="small" color="#000" />
                  : <Text style={styles.saveBtnText}>حفظ</Text>
                }
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#000' },
  centered:          { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },

  // Guest
  guestContainer:    { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center', padding: 30 },
  guestTitle:        { color: '#fff', fontSize: 24, fontWeight: 'bold', marginTop: 20 },
  guestText:         { color: '#888', fontSize: 14, marginVertical: 12, textAlign: 'center', lineHeight: 22 },
  loginBtn:          { backgroundColor: '#EE1D52', paddingHorizontal: 40, paddingVertical: 14, borderRadius: 30, marginTop: 10 },
  loginBtnText:      { color: '#fff', fontWeight: 'bold', fontSize: 16 },

  // Header
  header:            { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 55, paddingBottom: 15 },
  headerTitle:       { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  iconBtn:           { padding: 6 },

  // Profile section
  profileSection:    { alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 20 },
  avatarWrapper:     { position: 'relative', marginBottom: 14 },
  avatar:            { width: 100, height: 100, borderRadius: 50, borderWidth: 2.5, borderColor: '#EE1D52' },
  cameraOverlay:     { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#EE1D52', width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#000' },
  username:          { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 6 },
  bio:               { color: '#bbb', fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 14, paddingHorizontal: 20 },
  bioPlaceholder:    { color: '#444', fontSize: 13, marginBottom: 14, fontStyle: 'italic' },
  editBtn:           { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 20, paddingVertical: 9, borderRadius: 20, gap: 6, marginBottom: 22 },
  editBtnText:       { color: '#000', fontWeight: '700', fontSize: 14 },

  // Stats
  statsRow:          { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 30, gap: 0, width: '100%', justifyContent: 'space-around' },
  statItem:          { alignItems: 'center', flex: 1 },
  statNumber:        { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  statLabel:         { color: '#888', fontSize: 12, marginTop: 3 },
  statDivider:       { width: 1, height: 35, backgroundColor: '#333' },

  // Grid
  gridHeader:        { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 0.5, borderTopColor: '#222' },
  gridHeaderText:    { color: '#fff', fontSize: 15, fontWeight: '600' },
  grid:              { flexDirection: 'row', flexWrap: 'wrap' },
  gridItem:          { width: GRID_SIZE, height: GRID_SIZE * 1.4, margin: 0.75, position: 'relative' },
  gridImage:         { width: '100%', height: '100%', backgroundColor: '#111' },
  gridOverlay:       { position: 'absolute', bottom: 5, left: 5, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  gridLikes:         { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  emptyGrid:         { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyText:         { color: '#555', fontSize: 15 },
  uploadHintBtn:     { backgroundColor: '#EE1D52', paddingHorizontal: 25, paddingVertical: 10, borderRadius: 20, marginTop: 5 },
  uploadHintText:    { color: '#fff', fontWeight: 'bold' },

  // Modal
  modalOverlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet:        { backgroundColor: '#111', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  modalHandle:       { width: 40, height: 4, backgroundColor: '#333', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  modalTitle:        { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  fieldLabel:        { color: '#888', fontSize: 13, marginBottom: 6, marginTop: 8 },
  fieldInput:        { backgroundColor: '#1e1e1e', color: '#fff', borderRadius: 12, paddingHorizontal: 15, paddingVertical: 12, fontSize: 15, borderWidth: 1, borderColor: '#2a2a2a' },
  fieldInputMulti:   { height: 90, marginBottom: 4 },
  charCount:         { color: '#444', fontSize: 11, textAlign: 'right', marginBottom: 20 },
  modalButtons:      { flexDirection: 'row', gap: 12, marginTop: 8 },
  cancelBtn:         { flex: 1, paddingVertical: 13, borderRadius: 14, borderWidth: 1, borderColor: '#333', alignItems: 'center' },
  cancelBtnText:     { color: '#888', fontSize: 15 },
  saveBtn:           { flex: 2, paddingVertical: 13, borderRadius: 14, backgroundColor: '#EE1D52', alignItems: 'center' },
  saveBtnText:       { color: '#fff', fontSize: 15, fontWeight: 'bold' },
});
