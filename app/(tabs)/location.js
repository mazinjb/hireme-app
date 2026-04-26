import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions, ActivityIndicator, Image, FlatList, Pressable } from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '../../src/lib/supabase';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

const { width, height } = Dimensions.get('window');

export default function LocationScreen() {
  const [userLocation, setUserLocation] = useState(null);
  const [professionals, setProfessionals] = useState([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    (async () => {
      try {
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          let location = await Location.getCurrentPositionAsync({});
          setUserLocation(location.coords);
        }
        fetchProfessionals();
      } catch (e) {
        console.warn(e);
        setLoading(false);
      }
    })();
  }, []);

  async function fetchProfessionals() {
    try {
      // نجلب المستخدمين الذين لديهم مواقع مسجلة
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .not('location_name', 'is', null);
      
      if (error) throw error;
      setProfessionals(data || []);
    } catch (e) {
      console.warn("Error fetching professionals:", e);
    } finally {
      setLoading(false);
    }
  }

  const renderProfessional = ({ item }) => (
    <Pressable 
      style={styles.card} 
      onPress={() => router.push({ pathname: '/', params: { initialUserId: item.id } })}
    >
      <Image source={{ uri: item.avatar_url || `https://ui-avatars.com/api/?name=${item.username}&background=random` }} style={styles.avatar} />
      <View style={styles.info}>
        <Text style={styles.username}>@{item.username}</Text>
        <View style={styles.locationRow}>
          <Ionicons name="location" size={14} color="#EE1D52" />
          <Text style={styles.locationName}>{item.location_name}</Text>
        </View>
        <Text style={styles.tagline}>محترف متاح للعمل قريباً منك</Text>
      </View>
      <View style={styles.actionBtn}>
        <Ionicons name="chevron-forward" size={20} color="#666" />
      </View>
    </Pressable>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#EE1D52" />
        <Text style={styles.loadingText}>جاري البحث عن محترفين قريباً منك...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>استكشاف القريبين</Text>
        <Text style={styles.headerSubtitle}>محترفون في منطقتك الحالية</Text>
      </View>

      <FlatList
        data={professionals}
        keyExtractor={(item) => item.id}
        renderItem={renderProfessional}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="map-outline" size={80} color="#333" />
            <Text style={styles.emptyText}>لا يوجد محترفون مسجلون في هذه المنطقة حالياً</Text>
          </View>
        }
        refreshing={loading}
        onRefresh={fetchProfessionals}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  loadingText: { color: '#fff', marginTop: 10 },
  header: { paddingTop: 60, paddingHorizontal: 20, marginBottom: 20 },
  headerTitle: { color: '#fff', fontSize: 28, fontWeight: 'bold' },
  headerSubtitle: { color: '#888', fontSize: 14, marginTop: 5 },
  listContent: { paddingHorizontal: 20, paddingBottom: 100 },
  card: { 
    flexDirection: 'row', 
    backgroundColor: '#111', 
    borderRadius: 15, 
    padding: 15, 
    marginBottom: 15, 
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#222'
  },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#333' },
  info: { flex: 1, marginLeft: 15 },
  username: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  locationName: { color: '#EE1D52', fontSize: 13, marginLeft: 4, fontWeight: '600' },
  tagline: { color: '#666', fontSize: 12, marginTop: 4 },
  actionBtn: { width: 30, alignItems: 'center' },
  emptyContainer: { alignItems: 'center', marginTop: 100 },
  emptyText: { color: '#555', fontSize: 16, textAlign: 'center', marginTop: 20, paddingHorizontal: 40 }
});
