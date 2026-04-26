import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet, View, Text, Modal, Pressable, FlatList,
  TextInput, KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, Alert, Keyboard, TouchableOpacity
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { supabase } from '../lib/supabase';

// ─── مولّد UUID فريد بدون مكتبات خارجية ───────────────────────────────────
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function CommentsModal({ visible, onClose, videoId, currentUserId }) {
  const [comments, setComments]     = useState([]);
  const [newComment, setNewComment] = useState('');
  const [isLoading, setIsLoading]   = useState(true);
  const [isPosting, setIsPosting]   = useState(false);

  // ─── القفل الأساسي: يعمل بشكل متزامن (synchronous) دون انتظار React ─────
  const lockRef          = useRef(false);
  // ─── UUID جاهز مسبقاً للتعليق القادم - يُنشأ مرة واحدة فقط لكل إرسال ────
  const pendingIdRef     = useRef(null);
  // ─── المرجع الخارجي للـ TextInput لإدارة التركيز ─────────────────────────
  const inputRef         = useRef(null);

  // ──────────────────────────────────────────────────────────────────────────
  //  جلب التعليقات
  // ──────────────────────────────────────────────────────────────────────────
  const fetchComments = useCallback(async () => {
    if (!videoId) return;
    setIsLoading(true);
    try {
      const { data: commentsData, error } = await supabase
        .from('video_comments')
        .select('id, content, created_at, user_id')
        .eq('video_id', videoId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (!commentsData?.length) { setComments([]); return; }

      const userIds = [...new Set(commentsData.map(c => c.user_id))];
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, username, avatar_url')
        .in('id', userIds);

      const map = {};
      (profilesData || []).forEach(p => { map[p.id] = p; });

      setComments(commentsData.map(c => ({
        ...c,
        profiles: map[c.user_id] || { username: 'user', avatar_url: null },
      })));
    } catch (e) {
      console.warn('fetchComments error:', e.message);
    } finally {
      setIsLoading(false);
    }
  }, [videoId]);

  // جلب التعليقات عند فتح الـ Modal فقط
  useEffect(() => {
    if (visible && videoId) {
      setComments([]);
      lockRef.current = false; // إعادة ضبط القفل عند كل فتح
      pendingIdRef.current = null;
      fetchComments();
    }
  }, [visible, videoId]); // eslint-disable-line

  // ──────────────────────────────────────────────────────────────────────────
  //  إرسال التعليق — مع حماية ثلاثية:
  //   1) lockRef  → متزامن، يمنع أي استدعاء ثانٍ فور الأول
  //   2) UUID ثابت → نفس UUID لأي إرسالين متزامنين = upsert يتجاهل الثاني
  //   3) مسح الحقل فوراً → المستخدم يرى النص اختفى وليس هناك ما يرسله
  // ──────────────────────────────────────────────────────────────────────────
  const handlePostComment = useCallback(async () => {
    // ① القفل المتزامن — الأهم والأسرع
    if (lockRef.current) return;
    if (!newComment.trim() || !currentUserId) return;

    lockRef.current = true;

    // ② توليد UUID واحد لهذه المحاولة (يُثبَّت في ref)
    if (!pendingIdRef.current) {
      pendingIdRef.current = generateUUID();
    }
    const commentId   = pendingIdRef.current;
    const commentText = newComment.trim();

    // ③ مسح الحقل وإخفاء الكيبورد فوراً
    setNewComment('');
    setIsPosting(true);
    Keyboard.dismiss();

    try {
      // ④ upsert بـ UUID محدد — إذا وصل طلبان بنفس الـ id، الثاني يُتجاهل
      const { data: insertData, error: insertError } = await supabase
        .from('video_comments')
        .upsert(
          { id: commentId, video_id: videoId, user_id: currentUserId, content: commentText },
          { onConflict: 'id', ignoreDuplicates: true }
        )
        .select('id, content, created_at')
        .single();

      if (insertError) throw insertError;

      // جلب بيانات الملف الشخصي
      const { data: profile } = await supabase
        .from('profiles')
        .select('username, avatar_url')
        .eq('id', currentUserId)
        .single();

      // ⑤ إضافة للقائمة مع منع التكرار
      const obj = {
        id:       insertData.id,
        content:  insertData.content,
        created_at: insertData.created_at,
        profiles: profile || { username: 'user', avatar_url: null },
      };
      setComments(prev => prev.some(c => c.id === obj.id) ? prev : [obj, ...prev]);

      // تحديث عداد التعليقات في الخلفية
      (async () => {
        try { await supabase.rpc('increment_comment_count', { p_video_id: videoId }); } catch (_) {}
      })();

      // ⑥ إعادة تعيين UUID للإرسال القادم
      pendingIdRef.current = null;

    } catch (e) {
      console.error('postComment error:', e.message);
      setNewComment(commentText); // إعادة النص للمستخدم عند الفشل
      pendingIdRef.current = null;
      Alert.alert(
        'خطأ في الإرسال',
        e.message?.includes('security')
          ? 'تأكد من تسجيل الدخول أولاً.'
          : 'تعذر حفظ التعليق: ' + (e.message || 'حاول مرة أخرى')
      );
    } finally {
      lockRef.current = false;
      setIsPosting(false);
    }
  }, [newComment, currentUserId, videoId]);

  // ──────────────────────────────────────────────────────────────────────────
  //  الواجهة
  // ──────────────────────────────────────────────────────────────────────────
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.dismissArea} onPress={onClose} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.container}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>التعليقات ({comments.length})</Text>
            <Pressable onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#333" />
            </Pressable>
          </View>

          {/* القائمة */}
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color="#EE1D52" />
            </View>
          ) : (
            <FlatList
              data={comments}
              keyExtractor={item => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <View style={styles.commentItem}>
                  <Image
                    source={{
                      uri: item.profiles?.avatar_url ||
                        `https://ui-avatars.com/api/?name=${item.profiles?.username || 'U'}&background=random`
                    }}
                    style={styles.avatar}
                  />
                  <View style={styles.commentContent}>
                    <Text style={styles.username}>@{item.profiles?.username || 'user'}</Text>
                    <Text style={styles.text}>{item.content}</Text>
                    <Text style={styles.date}>
                      {new Date(item.created_at).toLocaleDateString('ar-SA')}
                    </Text>
                  </View>
                </View>
              )}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>لا توجد تعليقات بعد. كن أول من يعلق!</Text>
                </View>
              }
            />
          )}

          {/* حقل الإدخال */}
          <View style={styles.inputContainer}>
            <TextInput
              ref={inputRef}
              style={styles.input}
              placeholder="أضف تعليقاً..."
              placeholderTextColor="#999"
              value={newComment}
              onChangeText={setNewComment}
              multiline
              disableFullscreenUI={true}
              blurOnSubmit={false}
            />
            <TouchableOpacity
              onPress={handlePostComment}
              disabled={!newComment.trim() || isPosting}
              style={[
                styles.sendButton,
                (!newComment.trim() || isPosting) && { opacity: 0.4 }
              ]}
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              activeOpacity={0.7}
            >
              {isPosting
                ? <ActivityIndicator size="small" color="#EE1D52" />
                : <Ionicons name="send" size={22} color="#EE1D52" />
              }
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay:          { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  dismissArea:      { flex: 1 },
  container:        { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, height: '70%', paddingBottom: Platform.OS === 'ios' ? 20 : 10 },
  header:           { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  title:            { fontSize: 16, fontWeight: 'bold', color: '#000' },
  closeButton:      { padding: 5 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent:      { padding: 15, flexGrow: 1 },
  commentItem:      { flexDirection: 'row', marginBottom: 20 },
  avatar:           { width: 36, height: 36, borderRadius: 18, marginRight: 12 },
  commentContent:   { flex: 1 },
  username:         { fontSize: 13, fontWeight: 'bold', color: '#555', marginBottom: 2 },
  text:             { fontSize: 14, color: '#333', lineHeight: 20 },
  date:             { fontSize: 11, color: '#999', marginTop: 4 },
  emptyContainer:   { alignItems: 'center', marginTop: 50 },
  emptyText:        { color: '#999', fontSize: 14 },
  inputContainer:   { flexDirection: 'row', alignItems: 'center', padding: 10, borderTopWidth: 0.5, borderTopColor: '#eee', backgroundColor: '#f9f9f9' },
  input:            { flex: 1, backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 8, fontSize: 14, maxHeight: 100, textAlign: 'right' },
  sendButton:       { marginLeft: 10, padding: 8 },
});
