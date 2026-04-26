import React, { useState, useEffect, useRef, memo } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';

const ProgressBar = memo(({ player, isActive, isDraggingGlobal, isDragActive, dragProgress }) => {
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const rafId = useRef(null);

  const formatTime = (seconds) => {
    if (!seconds || isNaN(seconds)) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  useEffect(() => {
    const update = () => {
      // برمجة دفاعية: التأكد من وجود كائن الـ Native قبل القراءة
      if (player && typeof player === 'object' && isActive && !isDraggingGlobal.current) {
        try {
          const current = player.currentTime;
          const total = player.duration;
          setCurrentTime(current);
          setDuration(total);
          if (total > 0) setProgress(current / total);
        } catch (e) {
          return; 
        }
      }
      rafId.current = requestAnimationFrame(update);
    };

    if (isActive) rafId.current = requestAnimationFrame(update);
    else setProgress(0);

    return () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, [isActive, player, isDraggingGlobal]);

  const displayProgress = isDragActive && dragProgress !== null ? dragProgress : progress;
  const { width } = Dimensions.get('screen');

  return (
    <View style={styles.progressWrapper}>
      {isDragActive && (
        <View style={[styles.dragTooltip, { left: Math.max(10, Math.min(width - 120, displayProgress * width - 50)) }]}>
          <Text style={styles.dragTooltipText}>
            {formatTime(isDragActive && dragProgress !== null ? dragProgress * duration : currentTime)} / {formatTime(duration)}
          </Text>
        </View>
      )}
      <View style={[styles.scrubTrack, isDragActive && { height: 6, borderRadius: 3 }]}>
        <View style={[styles.scrubFill, { width: `${displayProgress * 100}%` }, isDragActive && { borderRadius: 3 }]}>
          {isDragActive && <View style={styles.scrubThumb} />}
        </View>
      </View>
      {!isDragActive && (
        <View style={styles.staticTimeContainer}>
          <Text style={styles.staticTimeText}>{formatTime(currentTime)} / {formatTime(duration)}</Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  progressWrapper: { width: '100%', justifyContent: 'center' },
  scrubTrack: { height: 2.5, backgroundColor: 'rgba(255,255,255,0.3)', width: '100%' },
  scrubFill: { height: '100%', backgroundColor: '#fff' },
  scrubThumb: { position: 'absolute', right: -8, top: -5, width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff', shadowColor: '#000', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 4, elevation: 3 },
  dragTooltip: { position: 'absolute', bottom: 15, backgroundColor: 'rgba(0,0,0,0.8)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: '#EE1D52' },
  dragTooltipText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  staticTimeContainer: { position: 'absolute', left: 0, bottom: 8 },
  staticTimeText: { color: '#fff', fontSize: 12, fontWeight: 'bold', textShadowColor: '#000', textShadowRadius: 3 },
});

export default ProgressBar;
