import React from 'react';
import { View, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BottomNav() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bottomNav, { bottom: insets.bottom + 25 }]}>
      <Ionicons name="home" size={24} color="white" />
      <Ionicons name="compass-outline" size={24} color="#888" />
      <View style={styles.addButton}><Ionicons name="add" size={22} color="black" /></View>
      <Ionicons name="notifications-outline" size={24} color="#888" />
      <Ionicons name="person-outline" size={24} color="#888" />
    </View>
  );
}

const styles = StyleSheet.create({
  bottomNav: { 
    position: 'absolute', left: 60, right: 60, height: 60, flexDirection: 'row', 
    justifyContent: 'space-around', alignItems: 'center', backgroundColor: 'rgba(20, 20, 20, 0.98)', 
    borderRadius: 30, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.1)' 
  },
  addButton: { 
    width: 40, height: 26, backgroundColor: '#fff', borderRadius: 8, 
    justifyContent: 'center', alignItems: 'center', borderLeftWidth: 3, 
    borderLeftColor: '#69C9D0', borderRightWidth: 3, borderRightColor: '#EE1D52' 
  }
});
