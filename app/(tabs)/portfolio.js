import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Image, Pressable, ActivityIndicator, Dimensions } from 'react-native';
import { supabase } from '../../src/lib/supabase';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';

const { width } = Dimensions.get('window');
const COLUMN_WIDTH = width / 3;

export default function PortfolioScreen() {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetchGlobalVideos();
  }, []);

  async function fetchGlobalVideos() {
    try {
      const { data, error } = await supabase
        .from('videos')
        .select('*, profiles(username, avatar_url)')
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;
      setVideos(data || []);
    } catch (e) {
      console.warn("Error fetching global videos:", e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>وسائط عمل</Text>
        <Pressable onPress={fetchGlobalVideos} style={styles.refreshBtn}>
          <Ionicons name="refresh" size={20} color="#fff" />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#EE1D52" />
        </View>
      ) : (
        <FlatList
          data={videos}
          numColumns={3}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <Pressable 
              style={styles.gridItem}
              onPress={() => router.push({ pathname: '/', params: { initialVideoId: item.id } })}
            >
              <View style={styles.placeholder}>
                 {/* Here we would normally show a thumbnail. Since Cloudflare has thumbnails: */}
                 <Image 
                   source={{ uri: `https://customer-xizyh9rxmtxm3e72.cloudflarestream.com/${item.video_uid}/thumbnails/thumbnail.jpg?time=1s&height=300` }}
                   style={StyleSheet.absoluteFill}
                   resizeMode="cover"
                 />
                 <View style={styles.statsBadge}>
                    <Ionicons name="play" size={10} color="#fff" />
                    <Text style={styles.statsText}>{item.likes || 0}</Text>
                 </View>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>لا توجد فيديوهات متاحة حالياً</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 50, backgroundColor: '#000' },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  refreshBtn: { padding: 5 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  gridItem: { width: COLUMN_WIDTH, height: COLUMN_WIDTH * 1.5, padding: 1 },
  placeholder: { flex: 1, backgroundColor: '#111', justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: '#888', fontSize: 16 },
  statsBadge: { position: 'absolute', bottom: 5, left: 5, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 5, borderRadius: 5 },
  statsText: { color: '#fff', fontSize: 10, fontWeight: 'bold' }
});
