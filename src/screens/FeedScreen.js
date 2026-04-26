import React, { useState, useEffect, useRef, useCallback } from 'react';
import { StyleSheet, View, Text, FlatList, Pressable, StatusBar, Animated, Dimensions, ActivityIndicator, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import VideoItem from '../components/VideoItem';
import { supabase } from '../lib/supabase';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Audio } from 'expo-av';
import { useRouter } from 'expo-router';
import { DeviceEventEmitter } from 'react-native';
import * as Location from 'expo-location';

const { height } = Dimensions.get('screen');

export default function FeedScreen() {
  const router = useRouter();
  const [feed, setFeed] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const isUploadingRef = useRef(false);
  const flatListRef = useRef(null);
  
  const setUploadingState = useCallback((state) => {
    setIsUploading(state);
    isUploadingRef.current = state;
    DeviceEventEmitter.emit('uploadStateChanged', state);
  }, []);

  const [isPickerActive, setIsPickerActive] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [globalMuted, setGlobalMuted] = useState(false);
  const [currentUsername, setCurrentUsername] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [likedVideoIds, setLikedVideoIds] = useState(new Set());
  const [savedVideoIds, setSavedVideoIds] = useState(new Set());
  const [followingUserIds, setFollowingUserIds] = useState(new Set());
  const insets = useSafeAreaInsets();

  const globalUiOpacity = useRef(new Animated.Value(1)).current;
  const [globalInteractable, setGlobalInteractable] = useState(true);

  const handleUiToggle = useCallback((visible) => {
    Animated.timing(globalUiOpacity, { toValue: visible ? 1 : 0, duration: visible ? 300 : 500, useNativeDriver: true }).start();
    setGlobalInteractable(visible);
  }, [globalUiOpacity]);

  const handleToggleMute = useCallback(() => {
    setGlobalMuted(prev => !prev);
  }, []);

  const processBackgroundUpload = async (asset, userSession) => {
    try {
      setUploadingState(true);

      // جلب الموقع الجغرافي قبل الرفع (مع مهلة 5 ثواني لتجنب التعليق)
      let locationData = { lat: null, lng: null, name: null };
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Promise.race([
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('location_timeout')), 5000))
          ]);
          locationData.lat = loc.coords.latitude;
          locationData.lng = loc.coords.longitude;
          
          const reverse = await Location.reverseGeocodeAsync({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude
          });
          if (reverse.length > 0) {
            const addr = reverse[0];
            locationData.name = `${addr.city || addr.region || ''}، ${addr.street || addr.name || ''}`.trim();
          }
        }
      } catch (locErr) {
        // الرفع يكمل بدون موقع إذا انتهت المهلة أو حدث خطأ
        console.warn("Location skipped (timeout or denied):", locErr.message);
      }

      const { uri, mimeType, fileName: resultFileName } = asset;
      const fileName = resultFileName || uri.split('/').pop();
      const fileType = mimeType || 'video/mp4';

      console.log("الارسال الى get-upload-url...", { fileName, fileType });
      const { data, error } = await supabase.functions.invoke('get-upload-url', {
        body: { fileName, contentType: fileType },
        headers: {
          Authorization: `Bearer ${process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY}`
        }
      });

      if (error) {
        let errorDetails = error.message;
        try {
          if (error.context && typeof error.context.text === 'function') {
            const bodyText = await error.context.text();
            try {
              const ctx = JSON.parse(bodyText);
              errorDetails += `\n${ctx.error || ''} ${ctx.details || ''}`;
            } catch (jsonError) {
              errorDetails += `\n${bodyText}`;
            }
          }
        } catch(e) {
          console.warn("Could not parse error context:", e);
        }
        throw new Error(`${errorDetails} | Payload: ${fileName}, ${fileType} | ErrorObj: ${JSON.stringify(error)}`);
      }
      if (!data) throw new Error("لم يتم إرجاع بيانات من الاستدعاء");

      const uploadUrl = data.uploadURL;
      const videoUid = data.uid;

      if (uploadUrl) {
        const uploadRes = await FileSystem.uploadAsync(uploadUrl, uri, {
          fieldName: 'file',
          httpMethod: 'POST',
          uploadType: FileSystem.FileSystemUploadType?.MULTIPART ?? 1,
          mimeType: fileType,
        });

        if (uploadRes.status !== 200 && uploadRes.status !== 201) {
          throw new Error('فشل رفع الملف إلى الخادم. الحالة: ' + uploadRes.status);
        }

        // التأكد من وجود ملف شخصي للمستخدم (مهم بعد مسح البيانات)
        await supabase.from('profiles').upsert({
          id: userSession.user.id,
          username: userSession.user.email?.split('@')[0] || 'user_' + userSession.user.id.substring(0, 6),
          avatar_url: userSession.user.user_metadata?.avatar_url || null,
        }, { onConflict: 'id', ignoreDuplicates: true });

        const { error: insertError } = await supabase.from('videos').insert({
          video_uid: videoUid,
          user_id: userSession.user.id,
          latitude: locationData.lat,
          longitude: locationData.lng,
          location_name: locationData.name
        });
        if (insertError) throw new Error("لم يتم إضافته لجدول الفيديوهات: " + insertError.message);

      } else {
        throw new Error('لم أتمكن من إيجاد uploadURL');
      }

      Alert.alert(
        'تم الرفع بنجاح',
        'هل تريد النشر أم فقط الحفظ؟',
        [
          {
            text: 'فقط الحفظ',
            style: 'cancel',
            onPress: () => {
              console.log('تم حفظ الفيديو ولم يتم نشره في الفيد');
              // ملاحظة: يمكنك لاحقاً تحديث قاعدة البيانات لتغيير حالة الفيديو إلى "مسودة"
            }
          },
          {
            text: 'النشر',
            onPress: () => {
              console.log('تم النشر بنجاح، بانتظار معالجة الفيديو');
              // نخبر المستخدم أن الفيديو قيد المعالجة
              Alert.alert(
                'تم النشر',
                'الفيديو الآن قيد المعالجة (Processing) لضمان أعلى جودة، سيظهر في الفيد الخاص بك خلال ثوانٍ معدودة.'
              );
              // تأخير تحديث الفيد لمدة 20 ثانية لإعطاء Cloudflare وقتاً لمعالجة الفيديو
              setTimeout(() => {
                fetchFeed();
              }, 20000);
            }
          }
        ]
      );
    } catch (e) {
      console.warn("⚠️ حدث خطأ أثناء الرفع:", e);
      Alert.alert('خطأ', 'تعذر رفع الفيديو. ' + (e.message || ''));
    } finally {
      setUploadingState(false);
    }
  };

  const handleVideoUpload = async () => {
    if (isUploadingRef.current) {
      Alert.alert('عذراً', 'جاري رفع فيديو آخر في الخلفية، يرجى الانتظار.');
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      Alert.alert(
        'تسجيل الدخول مطلوب',
        'يجب عليك تسجيل الدخول لتتمكن من إضافة الفيديوهات.',
        [
          { text: 'إلغاء', style: 'cancel' },
          { text: 'تسجيل الدخول', onPress: () => router.push('/login') }
        ]
      );
      return;
    }

    setIsPickerActive(true);
    Alert.alert(
      'إضافة فيديو',
      'كيف تفضل إضافة الفيديو؟',
      [
        {
          text: 'تصوير بكاميرا الجوال 🎥',
          onPress: async () => {
            try {
              const cameraPerm = await ImagePicker.requestCameraPermissionsAsync();
              const micPerm = await Audio.requestPermissionsAsync();
              
              if (cameraPerm.status !== 'granted' || micPerm.status !== 'granted') {
                Alert.alert('صلاحيات مطلوبة', 'التطبيق يحتاج إلى صلاحيات الكاميرا والمايكروفون لتسجيل الفيديو بالصوت.');
                setIsPickerActive(false);
                return;
              }

              let result = await ImagePicker.launchCameraAsync({
                mediaTypes: ['videos'],
                allowsEditing: true,
                quality: 1,
              });

              setIsPickerActive(false);
              if (!result.canceled && result.assets?.length > 0) {
                processBackgroundUpload(result.assets[0], session);
              }
            } catch (e) {
              setIsPickerActive(false);
              console.warn("⚠️ Error recording video:", e);
              Alert.alert('خطأ', `حدث مشكلة أثناء تشغيل الكاميرا: ${e.message || e}`);
            }
          }
        },
        {
          text: 'من الاستوديو 🖼️',
          onPress: async () => {
            try {
              let result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['videos'],
                allowsEditing: true,
                quality: 1,
              });

              setIsPickerActive(false);
              if (!result.canceled && result.assets?.length > 0) {
                processBackgroundUpload(result.assets[0], session);
              }
            } catch (e) {
              setIsPickerActive(false);
              console.warn("⚠️ Error picking video:", e);
            }
          }
        },
        { 
          text: 'إلغاء', 
          style: 'cancel',
          onPress: () => setIsPickerActive(false)
        }
      ],
      { cancelable: true, onDismiss: () => setIsPickerActive(false) }
    );
  };

  const fetchFeed = async () => {
    try {
      // استدعاء الـ Edge Function المخصصة
      const { data, error } = await supabase.functions.invoke('get-fyp-feed');
      if (error) throw error;
      
      if (data && data.feed) {
        const fixedFeed = data.feed.map(item => ({
          ...item,
          avatar: (!item.avatar || item.avatar.includes('pravatar.cc'))
            ? `https://ui-avatars.com/api/?name=${item.user || 'User'}&background=random`
            : item.avatar
        }));
        setFeed(fixedFeed);
      }
    } catch (e) {
      console.warn("⚠️ حدث خطأ في استدعاء Edge Function. تأكد من نشرها، أو دعونا نجلب من الجدول مباشرة.", e);
      // Fallback: جلب مباشر من الجدول في حال لم تكن الدالة منشورة
      const { data: fallbackData } = await supabase.from('videos').select('*, profiles(username, avatar_url)').order('created_at', { ascending: false }).limit(10);
      if (fallbackData) {
        const pData = fallbackData.map(v => ({
          id: v.id, 
          video_uid: v.video_uid, 
          author_id: v.user_id,
          user: v.profiles?.username || 'user_' + (v.user_id?.substring(0,5) || 'anon'), 
          avatar: v.profiles?.avatar_url || `https://ui-avatars.com/api/?name=${v.profiles?.username || 'User'}&background=random`,
          description: v.description || v.file_name || '', 
          location_name: v.location_name || '',
          likes: v.likes || 0, 
          comments: v.comments || 0, 
          saves: v.saves || 0, 
          shares: v.shares || 0
        }));
        setFeed(pData);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // دالة لجلب بيانات المستخدم (إعجابات، متابعات، إلخ) بشكل كامل
  const refreshUserData = async (session) => {
    if (!session) {
      setLikedVideoIds(new Set());
      setSavedVideoIds(new Set());
      setFollowingUserIds(new Set());
      setCurrentUserId(null);
      setCurrentUsername(null);
      return;
    }

    const uid = session.user.id;
    setCurrentUserId(uid);
    
    // جلب البيانات بشكل متوازي لسرعة الأداء
    try {
      const [profileRes, likesRes, savesRes, followersRes] = await Promise.all([
        supabase.from('profiles').select('username').eq('id', uid).single(),
        supabase.from('video_likes').select('video_id').eq('user_id', uid),
        supabase.from('video_saves').select('video_id').eq('user_id', uid),
        supabase.from('followers').select('following_id').eq('follower_id', uid)
      ]);

      if (profileRes.data) setCurrentUsername(profileRes.data.username);
      if (likesRes.data) setLikedVideoIds(new Set(likesRes.data.map(l => l.video_id)));
      if (savesRes.data) setSavedVideoIds(new Set(savesRes.data.map(s => s.video_id)));
      if (followersRes.data) setFollowingUserIds(new Set(followersRes.data.map(f => f.following_id)));
    } catch (e) {
      console.warn("Error refreshing user data:", e);
    }
  };

  useEffect(() => {
    fetchFeed();

    // الاستماع لتغييرات حالة تسجيل الدخول (دخول/خروج/تحديث جلسة)
    const { data: { subscription: authSubscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log("Auth event changed:", event);
      refreshUserData(session);
    });

    const followListener = DeviceEventEmitter.addListener('userFollowed', (userId) => {
      setFollowingUserIds(prev => {
        const newSet = new Set(prev);
        newSet.add(userId);
        return newSet;
      });
    });

    const likeToggledListener = DeviceEventEmitter.addListener('videoLikedToggled', ({ videoId, isLiked }) => {
      setLikedVideoIds(prev => {
        const newSet = new Set(prev);
        if (isLiked) newSet.add(videoId);
        else newSet.delete(videoId);
        return newSet;
      });
    });

    const saveToggledListener = DeviceEventEmitter.addListener('videoSavedToggled', ({ videoId, isSaved }) => {
      setSavedVideoIds(prev => {
        const newSet = new Set(prev);
        if (isSaved) newSet.add(videoId);
        else newSet.delete(videoId);
        return newSet;
      });
    });

    // تفعيل التحديث الفوري (Realtime) لجدول الفيديوهات
    const videoSubscription = supabase
      .channel('public:videos')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'videos' }, (payload) => {
        setFeed(currentFeed => currentFeed.map(video => 
          video.id === payload.new.id 
            ? { ...video, likes: payload.new.likes, comments: payload.new.comments, shares: payload.new.shares, saves: payload.new.saves } 
            : video
        ));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'videos' }, (payload) => {
        // تأخير إضافة الفيديو للفيد لمدة 20 ثانية حتى ينتهي كلاودفلير من المعالجة
        setTimeout(async () => {
          // جلب بيانات الملف الشخصي لصاحب الفيديو
          const { data: profile } = await supabase.from('profiles').select('username, avatar_url').eq('id', payload.new.user_id).single();
          
          const newVideo = {
            id: payload.new.id,
            video_uid: payload.new.video_uid,
            author_id: payload.new.user_id,
            user: profile?.username || 'user',
            avatar: profile?.avatar_url || `https://ui-avatars.com/api/?name=${profile?.username || 'User'}&background=random`,
            description: payload.new.description || payload.new.file_name || '',
            location_name: payload.new.location_name || '',
            likes: payload.new.likes || 0,
            comments: payload.new.comments || 0,
            saves: payload.new.saves || 0,
            shares: payload.new.shares || 0
          };

          setFeed(currentFeed => {
            if (currentFeed.some(v => v.id === newVideo.id)) return currentFeed;
            return [newVideo, ...currentFeed]; // إضافة الفيديو الجديد في أعلى القائمة
          });
        }, 20000); // 20 ثانية
      })
      .subscribe();

    // الاستماع لزر الإضافة
    const uploadListener = DeviceEventEmitter.addListener('triggerUpload', () => {
      handleVideoUpload();
    });

    // إيقاف الفيديو عند الانتقال لتبويب آخر
    const tabFocusListener = DeviceEventEmitter.addListener('tabFocusChanged', (isOtherTabActive) => {
      setIsPickerActive(isOtherTabActive);
    });

    // الانتقال لفيديو محدد من تبويب آخر
    const navigateToVideoListener = DeviceEventEmitter.addListener('navigateToVideo', (videoId) => {
      // نبحث عن الفيديو في الفيد الحالي
      setFeed(currentFeed => {
        const index = currentFeed.findIndex(v => v.id === videoId);
        if (index !== -1 && flatListRef.current) {
          // نضبط الـ activeIndex أولاً ثم نتمرر إليه
          setActiveIndex(index);
          setTimeout(() => {
            flatListRef.current?.scrollToIndex({ index, animated: false });
          }, 100);
        }
        return currentFeed; // لا نغير الفيد
      });
    });

    return () => {
      uploadListener.remove();
      tabFocusListener.remove();
      navigateToVideoListener.remove();
      followListener.remove();
      likeToggledListener.remove();
      saveToggledListener.remove();
      supabase.removeChannel(videoSubscription);
      authSubscription.unsubscribe();
    };
  }, []);

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#EE1D52" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent />

      {/* Header */}
      <Animated.View style={[styles.header, { top: insets.top + 10, opacity: globalUiOpacity }]} pointerEvents={globalInteractable ? "box-none" : "none"}>
        <Pressable style={styles.iconCircle}><Ionicons name="chevron-back" size={24} color="white" /></Pressable>
        <View style={styles.locationContainer}>
          <Ionicons name="location" size={14} color="#EE1D52" />
          <Text style={styles.locationText}>{feed[activeIndex]?.location_name || 'غير محدد'}</Text>
        </View>
        <Pressable style={styles.iconCircle}><Ionicons name="options" size={22} color="white" /></Pressable>
      </Animated.View>

      {isUploading && (
        <View style={[styles.uploadingToast, { top: insets.top + 60 }]}>
          <ActivityIndicator size="small" color="#fff" />
          <Text style={styles.uploadingText}>جاري رفع الفيديو...</Text>
        </View>
      )}

      <FlatList
        ref={flatListRef}
        data={feed}
        keyExtractor={item => item.id}
        renderItem={({ item, index }) => (
          <VideoItem
            item={item}
            isActive={index === activeIndex}
            isFocused={Math.abs(index - activeIndex) <= 1}
            globalMuted={globalMuted}
            toggleMute={handleToggleMute}
            bottomInset={insets.bottom}
            toggleGlobalUi={handleUiToggle}
            isPickerActive={isPickerActive}
            currentUsername={currentUsername}
            currentUserId={currentUserId}
            isInitiallyLiked={likedVideoIds.has(item.id)}
            isInitiallySaved={savedVideoIds.has(item.id)}
            isInitiallyFollowing={followingUserIds.has(item.author_id)}
          />
        )}
        pagingEnabled
        onScroll={(e) => {
          const newIndex = Math.round(e.nativeEvent.contentOffset.y / height);
          if (newIndex !== activeIndex) {
            setActiveIndex(newIndex);
          }
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        windowSize={5}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        removeClippedSubviews={false}
        getItemLayout={(data, index) => ({ length: height, offset: height * index, index })}
        onScrollToIndexFailed={(info) => {
          setTimeout(() => {
            flatListRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
          }, 100);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: { position: 'absolute', left: 20, right: 20, zIndex: 1000, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center', borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.2)' },
  locationContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, gap: 6, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.1)' },
  locationText: { color: 'white', fontSize: 12, fontWeight: '600' },
  bottomNav: { position: 'absolute', left: 60, right: 60, height: 60, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: 'rgba(20, 20, 20, 0.98)', borderRadius: 30, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.1)' },
  addButton: { width: 40, height: 26, backgroundColor: '#fff', borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderLeftWidth: 3, borderLeftColor: '#69C9D0', borderRightWidth: 3, borderRightColor: '#EE1D52' },
  uploadingToast: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.75)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 2000, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84, elevation: 5 },
  uploadingText: { color: 'white', fontSize: 13, fontWeight: '700' },
});
