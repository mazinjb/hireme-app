import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Header() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { top: insets.top + 10 }]}>
      <Pressable style={styles.iconCircle}>
        <Ionicons name="chevron-back" size={24} color="white" />
      </Pressable>
      <View style={styles.locationContainer}>
        <Ionicons name="location" size={14} color="#EE1D52" />
        <Text style={styles.locationText}>جدة، حي الروضة</Text>
      </View>
      <Pressable style={styles.iconCircle}>
        <Ionicons name="filter" size={20} color="white" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { 
    position: 'absolute', left: 20, right: 20, zIndex: 1000, 
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' 
  },
  iconCircle: { 
    width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', 
    justifyContent: 'center', alignItems: 'center', borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.2)' 
  },
  locationContainer: { 
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)', 
    paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, gap: 6, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.1)' 
  },
  locationText: { color: 'white', fontSize: 12, fontWeight: '600' }
});
