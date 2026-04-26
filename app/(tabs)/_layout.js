import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View, DeviceEventEmitter, Alert } from 'react-native';
import React, { useState, useEffect } from 'react';

export default function TabLayout() {
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('uploadStateChanged', setIsUploading);
    return () => sub.remove();
  }, []);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#000',
          borderTopWidth: 0,
          position: 'absolute',
          bottom: 0,
          height: 85,
          paddingBottom: 25,
        },
        tabBarActiveTintColor: '#fff',
        tabBarInactiveTintColor: '#888',
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'الرئيسية',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="portfolio"
        options={{
          title: 'وسائط عمل',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'images' : 'images-outline'} size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="upload"
        options={{
          title: '',
          tabBarIcon: ({ color }) => (
            <View style={{ 
              marginTop: 10, width: 45, height: 30, 
              backgroundColor: isUploading ? '#666' : '#fff', 
              borderRadius: 8, justifyContent: 'center', alignItems: 'center',
              opacity: isUploading ? 0.5 : 1 
            }}>
              <Ionicons name="add" size={24} color={isUploading ? "#ccc" : "#000"} />
            </View>
          ),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            if (isUploading) {
              Alert.alert('عذراً', 'جاري رفع فيديو آخر في الخلفية، يرجى الانتظار.');
            } else {
              DeviceEventEmitter.emit('triggerUpload');
            }
          },
        }}
      />
      <Tabs.Screen
        name="location"
        options={{
          title: 'موقعي',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'location' : 'location-outline'} size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'معلوماتي',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={24} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
