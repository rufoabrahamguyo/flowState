import React from 'react';
import { View, Text, StyleSheet, Image, Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');

export default function SplashScreen() {
  return (
    <View style={styles.container}>
      <Image 
        source={require('@/assets/images/splash-logo.png')} 
        style={styles.logo}
        resizeMode="contain"
      />
      <Text style={styles.appName}>FlowState</Text>
      <Text style={styles.tagline}>Master Your Focus. Build Your Future.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: width,
    height: height,
    backgroundColor: '#2C2C2E', // Dark gray background
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  logo: {
    width: 200,
    height: 200,
    marginBottom: 40,
  },
  appName: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 12,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 16,
    color: '#9BA1A6', // Lighter gray
    textAlign: 'center',
    fontWeight: '400',
  },
});
