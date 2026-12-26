import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Brand } from '@/constants/theme';

interface UserAvatarProps {
  uri?: string;
  name: string;
  size: number;
  borderColor?: string;
  borderWidth?: number;
  textColor?: string;
}

export function UserAvatar({
  uri,
  name,
  size,
  borderColor = Brand.primary,
  borderWidth = 3,
  textColor = Brand.primary,
}: UserAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const initial = name.charAt(0).toUpperCase() || '?';
  const fontSize = Math.round(size * 0.38);

  useEffect(() => {
    setImageFailed(false);
  }, [uri]);

  if (uri && !imageFailed) {
    return (
      <Image
        source={{ uri }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth,
          borderColor,
        }}
        contentFit="cover"
        onError={() => setImageFailed(true)}
      />
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth,
          borderColor,
          backgroundColor: borderColor + '22',
        },
      ]}
    >
      <Text style={[styles.initial, { fontSize, color: textColor }]}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontWeight: '700',
  },
});
