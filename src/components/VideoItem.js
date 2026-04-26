import React, { useState, useEffect, useRef, memo, useCallback } from 'react';
import { StyleSheet, View, Text, Dimensions, Pressable, Animated, PanResponder, Image, AppState, Platform, Alert, Share } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import ProgressBar from './ProgressBar';
import { formatNumber } from '../data/mockData';
import CommentsModal from './CommentsModal';
import { DeviceEventEmitter } from 'react-native';
import { useRouter } from 'expo-router';

import { supabase } from '../lib/supabase';

const { width, height } = Dimensions.get('screen');

const VideoItem = memo(({ item, isActive, isFocused, globalMuted, toggleMute, bottomInset, toggleGlobalUi, isPickerActive, currentUsername, currentUserId, isInitiallyLiked, isInitiallySaved, isInitiallyFollowing }) => {
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [dragProgress, setDragProgress] = useState(null);
  const [isLiked, setIsLiked] = useState(isInitiallyLiked || false);
  const [likesCount, setLikesCount] = useState(item.likes || 0);
  const [isFollowing, setIsFollowing] = useState(isInitiallyFollowing || false);
  const [isSaved, setIsSaved] = useState(isInitiallySaved || false);
  const [savesCount, setSavesCount] = useState(item.saves || 0);
  const [isCommentsVisible, setIsCommentsVisible] = useState(false);
  const isDragging = useRef(false);

  // تحديث حالة الإعجاب والمتابعة المحلية إذا تغيرت البيانات الأولية
  useEffect(() => {
    setIsLiked(isInitiallyLiked);
  }, [isInitiallyLiked]);

  useEffect(() => {
    setIsFollowing(isInitiallyFollowing);
  }, [isInitiallyFollowing]);

  useEffect(() => {
    setIsSaved(isInitiallySaved);
  }, [isInitiallySaved]);

  // الاستماع إذا تمت متابعة هذا الحساب من فيديو آخر له في نفس الجلسة
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('userFollowed', (userId) => {
      if (userId === item.author_id) {
        setIsFollowing(true);
      }
    });
    return () => sub.remove();
  }, [item.user]);

  // تحديث العداد المحلي إذا جاء تحديث من السيرفر (Realtime)
  useEffect(() => {
    setLikesCount(item.likes);
  }, [item.likes]);

  const handleLike = useCallback(async () => {
    if (!currentUserId) {
      Alert.alert(
        'تسجيل الدخول مطلوب',
        'يجب تسجيل الدخول أولاً للإعجاب بالفيديوهات.',
        [{ text: 'إلغاء', style: 'cancel' }, { text: 'تسجيل الدخول', onPress: () => router?.push('/login') }]
      );
      return;
    }

    if (item.author_id && item.author_id === currentUserId) {
      Alert.alert('تنبيه', 'لا يمكنك الإعجاب بالفيديو الخاص بك.');
      return;
    }
    
    // Optimistic UI update
    const newLikedState = !isLiked;
    setIsLiked(newLikedState);
    setLikesCount(prev => newLikedState ? prev + 1 : Math.max(prev - 1, 0));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const { error } = await supabase.rpc('toggle_like', {
        p_video_id: item.id,
        p_user_id: currentUserId
      });
      if (error) {
        console.warn('Error toggling like:', error);
        setIsLiked(!newLikedState); // التراجع في حال الفشل
        setLikesCount(prev => !newLikedState ? prev + 1 : Math.max(prev - 1, 0));
      } else {
        // تحديث الحالة في القائمة الرئيسية لضمان الثبات عند التمرير
        DeviceEventEmitter.emit('videoLikedToggled', { videoId: item.id, isLiked: newLikedState });
      }
    } catch (e) {
      console.warn('Exception toggling like:', e);
      setIsLiked(!newLikedState);
      setLikesCount(prev => !newLikedState ? prev + 1 : Math.max(prev - 1, 0));
    }
  }, [currentUserId, isLiked, item.id, currentUsername, item.user]);

  const handleFollow = useCallback(async () => {
    if (!currentUserId) {
      Alert.alert(
        'تسجيل الدخول مطلوب',
        'يجب تسجيل الدخول أولاً للمتابعة.',
        [{ text: 'إلغاء', style: 'cancel' }, { text: 'تسجيل الدخول', onPress: () => router?.push('/login') }]
      );
      return;
    }
    if (item.author_id === currentUserId) return;

    // Optimistic UI update
    setIsFollowing(true);
    DeviceEventEmitter.emit('userFollowed', item.author_id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const { error } = await supabase.rpc('toggle_follow', {
        p_following_id: item.author_id,
        p_follower_id: currentUserId
      });

      if (error) {
        console.warn('Error toggling follow:', error);
        setIsFollowing(false); // التراجع في حال الفشل
      }
    } catch (e) {
      console.warn('Exception toggling follow:', e);
      setIsFollowing(false);
    }
  }, [currentUserId, currentUsername, item.user]);

  const handleSave = useCallback(async () => {
    if (!currentUserId) {
      Alert.alert(
        'تسجيل الدخول مطلوب',
        'يجب تسجيل الدخول أولاً لحفظ الفيديوهات.',
        [{ text: 'إلغاء', style: 'cancel' }, { text: 'تسجيل الدخول', onPress: () => router?.push('/login') }]
      );
      return;
    }

    const newSavedState = !isSaved;
    setIsSaved(newSavedState);
    setSavesCount(prev => newSavedState ? prev + 1 : Math.max(prev - 1, 0));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const { error } = await supabase.rpc('toggle_save', {
        p_video_id: item.id,
        p_user_id: currentUserId
      });
      if (error) {
        setIsSaved(!newSavedState);
        setSavesCount(prev => !newSavedState ? prev + 1 : Math.max(prev - 1, 0));
      } else {
        DeviceEventEmitter.emit('videoSavedToggled', { videoId: item.id, isSaved: newSavedState });
      }
    } catch (e) {
      setIsSaved(!newSavedState);
      setSavesCount(prev => !newSavedState ? prev + 1 : Math.max(prev - 1, 0));
    }
  }, [currentUserId, isSaved, item.id]);

  const handleShare = useCallback(async () => {
    try {
      const result = await Share.share({
        message: `Check out this video by @${item.user} on HireMe! https://customer-xizyh9rxmtxm3e72.cloudflarestream.com/${item.video_uid}/manifest/video.m3u8`,
        url: `https://customer-xizyh9rxmtxm3e72.cloudflarestream.com/${item.video_uid}/manifest/video.m3u8`,
      });
      if (result.action === Share.sharedAction) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      console.warn("Error sharing:", error.message);
    }
  }, [item.user, item.video_uid]);

  // --- NEW FADE LOGIC ---
  const uiOpacity = useRef(new Animated.Value(1)).current;
  const isUiVisible = useRef(true);
  const hideTimer = useRef(null);
  const [uiInteractable, setUiInteractable] = useState(true);

  const hideUI = useCallback(() => {
    if (isExpanded || isDragActive) return;
    isUiVisible.current = false;
    setUiInteractable(false);
    Animated.timing(uiOpacity, { toValue: 0, duration: 500, useNativeDriver: true }).start();
    if (isActive && toggleGlobalUi) toggleGlobalUi(false);
  }, [uiOpacity, isExpanded, isDragActive, isActive, toggleGlobalUi]);

  const startHideTimer = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      hideUI();
    }, 2500);
  }, [hideUI]);

  const showUI = useCallback(() => {
    isUiVisible.current = true;
    setUiInteractable(true);
    Animated.timing(uiOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    if (isActive && toggleGlobalUi) toggleGlobalUi(true);
    startHideTimer();
  }, [uiOpacity, startHideTimer, isActive, toggleGlobalUi]);

  const handleScreenTap = useCallback(() => {
    if (isUiVisible.current) {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideUI();
    } else {
      showUI();
    }
  }, [hideUI, showUI]);

  useEffect(() => {
    if (isActive) {
      showUI();
    } else {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      uiOpacity.setValue(1);
      isUiVisible.current = true;
      setUiInteractable(true);
    }
    return () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
  }, [isActive, showUI, uiOpacity]);

  useEffect(() => {
    if (isDragActive || isExpanded) {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (!isUiVisible.current) showUI();
    } else if (isActive) {
      startHideTimer();
    }
  }, [isDragActive, isExpanded, isActive, showUI, startHideTimer]);
  // --- END FADE LOGIC ---

  const manifestExt = 'm3u8'; // HLS is generally more stable across platforms in expo-video
  // isFocused = الفيديو الحالي والمجاور (يمكن تحميله مسبقاً لسرعة التمرير)
  const videoSource = isFocused
    ? `https://customer-xizyh9rxmtxm3e72.cloudflarestream.com/${item.video_uid}/manifest/video.${manifestExt}`
    : null;
    
  const player = useVideoPlayer(videoSource, (p) => {
    p.loop = true;
    p.muted = globalMuted;
    p.volume = 1.0;
    // نشغل فقط الفيديو النشط، والمجاور يبقى في الذاكرة جاهزاً
    if (isActive && !isPickerActive) p.play();
    else p.pause();
  });

  useEffect(() => {
    if (!player || typeof player !== 'object') return;
    try {
      player.muted = globalMuted;
      player.volume = 1.0;
      if (isActive && !isPickerActive) {
        player.play();
      } else {
        player.pause();
      }
    } catch (e) { }
  }, [isActive, isPickerActive, globalMuted, player]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (!player || typeof player !== 'object') return;
      try {
        if (nextAppState === 'active') {
          if (isActive) player.play();
        } else {
          player.pause();
        }
      } catch (e) {}
    });

    return () => {
      subscription.remove();
    };
  }, [isActive, player]);

  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (_, g) => {
        isDragging.current = true;
        setIsDragActive(true);
        setDragProgress(Math.max(0, Math.min(1, g.x0 / width)));
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      },
      onPanResponderMove: (_, g) => {
        isDragging.current = true;
        setDragProgress(Math.max(0, Math.min(1, g.moveX / width)));
      },
      onPanResponderRelease: (_, g) => {
        const finalP = Math.max(0, Math.min(1, g.moveX / width));
        const currentPlayer = playerRef.current;
        if (currentPlayer && typeof currentPlayer === 'object') {
          try {
            if (currentPlayer.duration > 0) {
              currentPlayer.currentTime = finalP * currentPlayer.duration;
            }
          } catch (e) {
            console.warn("Error setting video time:", e);
          }
        }
        isDragging.current = false;
        setIsDragActive(false);
        setDragProgress(null);
        Haptics.selectionAsync();
      },
      onPanResponderTerminate: () => {
        isDragging.current = false;
        setIsDragActive(false);
        setDragProgress(null);
      }
    })
  ).current;

  return (
    <View style={{ width, height, backgroundColor: '#000' }}>
      {isFocused && player && (
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      )}
      <Pressable onPress={handleScreenTap} style={StyleSheet.absoluteFill} />

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: uiOpacity }]} pointerEvents={uiInteractable ? "box-none" : "none"}>
        <View style={[styles.rightActions, { bottom: (bottomInset || 15) + 130 }]}>
          {/* Profile Avatar */}
          <View style={styles.actionButton}>
            <View style={styles.avatarContainer}>
              <Image source={{ uri: item.avatar }} style={styles.avatarImage} />
              {!isFollowing && item.author_id !== currentUserId && (
                <Pressable style={styles.followBadge} onPress={handleFollow}>
                  <Ionicons name="add" size={10} color="white" />
                </Pressable>
              )}
            </View>
          </View>

          {/* Like */}
          <Pressable onPress={handleLike} style={styles.actionButton}>
            <Animated.View style={{ transform: [{ scale: isLiked ? 1.1 : 1 }] }}>
              <Ionicons 
                name={isLiked ? "heart" : "heart-outline"} 
                size={28} 
                color={isLiked ? "#EE1D52" : "white"} 
                style={styles.actionIcon} 
              />
            </Animated.View>
            <Text style={styles.actionText}>{formatNumber(likesCount)}</Text>
          </Pressable>

          {/* Comment */}
          <Pressable onPress={() => {
            if (!currentUserId) {
              Alert.alert(
                'تسجيل الدخول مطلوب',
                'يجب تسجيل الدخول أولاً للتعليق على الفيديوهات.',
                [{ text: 'إلغاء', style: 'cancel' }, { text: 'تسجيل الدخول', onPress: () => router.push('/login') }]
              );
              return;
            }
            setIsCommentsVisible(true);
          }} style={styles.actionButton}>
            <Ionicons name="chatbubble-ellipses" size={24} color="white" style={styles.actionIcon} />
            <Text style={styles.actionText}>{formatNumber(item.comments)}</Text>
          </Pressable>

          {/* Save */}
          <Pressable onPress={handleSave} style={styles.actionButton}>
            <Ionicons 
              name={isSaved ? "bookmark" : "bookmark-outline"} 
              size={24} 
              color={isSaved ? "#FFD700" : "white"} 
              style={styles.actionIcon} 
            />
            <Text style={[styles.actionText, isSaved && { color: "#FFD700" }]}>{formatNumber(savesCount)}</Text>
          </Pressable>

          {/* Share */}
          <Pressable onPress={handleShare} style={styles.actionButton}>
            <Ionicons name="arrow-redo" size={26} color="white" style={styles.actionIcon} />
            <Text style={styles.actionText}>{formatNumber(item.shares)}</Text>
          </Pressable>

          {/* Mute */}
          <Pressable onPress={toggleMute} style={[styles.actionButton, { marginTop: 5, marginBottom: 0 }]}>
            <Ionicons name={globalMuted ? "volume-mute" : "volume-high"} size={24} color="white" style={styles.actionIcon} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => setIsExpanded(!isExpanded)}
          style={[
            styles.videoMetadata,
            {
              bottom: (bottomInset || 15) + (isExpanded ? 120 : 130),
              width: isExpanded ? width - 40 : width * 0.75,
              zIndex: isExpanded ? 100 : 1,
              backgroundColor: isExpanded ? 'rgba(0,0,0,0.6)' : 'transparent',
              padding: isExpanded ? 15 : 0,
              borderRadius: isExpanded ? 15 : 0,
            }
          ]}
        >
          <View style={styles.userRow}>
            <Text style={styles.username}>@{item.user}</Text>
          </View>
          {item.description && (
            <View style={styles.descriptionContainer}>
              <Text style={styles.videoDescription} numberOfLines={isExpanded ? undefined : 2}>
                {item.description}
              </Text>
              {!isExpanded && <Text style={styles.moreText}>المزيد</Text>}
            </View>
          )}
        </Pressable>

        <View style={[styles.scrubContainer, { bottom: (bottomInset || 15) + 75 }]} {...panResponder.panHandlers}>
          <ProgressBar player={player} isActive={isActive} isDraggingGlobal={isDragging} isDragActive={isDragActive} dragProgress={dragProgress} />
        </View>
      </Animated.View>

      <CommentsModal 
        visible={isCommentsVisible} 
        onClose={() => setIsCommentsVisible(false)} 
        videoId={item.id}
        currentUserId={currentUserId}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  videoMetadata: { position: 'absolute', left: 20 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  username: { color: '#fff', fontWeight: 'bold', fontSize: 14, textShadowColor: '#000', textShadowRadius: 5 },
  descriptionContainer: { marginTop: 8 },
  videoDescription: { color: '#fff', fontSize: 13, textShadowColor: '#000', textShadowRadius: 5, lineHeight: 18 },
  moreText: { color: 'rgba(255,255,255,0.8)', fontWeight: 'bold', fontSize: 13, marginTop: 2, textShadowColor: '#000', textShadowRadius: 5 },
  rightActions: { position: 'absolute', right: 10, alignItems: 'center', backgroundColor: 'rgba(20, 20, 20, 0.65)', paddingVertical: 15, paddingHorizontal: 10, borderRadius: 30, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.1)' },
  actionButton: { alignItems: 'center', marginBottom: 15 },
  actionIcon: { textShadowColor: '#000', textShadowRadius: 4 },
  actionText: { color: '#fff', fontSize: 11, fontWeight: 'bold', marginTop: 4, textShadowColor: '#000', textShadowRadius: 4 },
  avatarContainer: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  avatarImage: { width: '100%', height: '100%', borderRadius: 19 },
  followBadge: { position: 'absolute', bottom: -8, backgroundColor: '#EE1D52', width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  scrubContainer: { position: 'absolute', width: '100%', height: 40, justifyContent: 'center' },
});

export default VideoItem;
