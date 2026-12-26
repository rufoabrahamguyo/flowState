import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Share,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Brand } from '@/constants/theme';

interface DayCompleteModalProps {
  visible: boolean;
  currentStreak: number;
  onClose: () => void;
}

export const DayCompleteModal: React.FC<DayCompleteModalProps> = ({
  visible,
  currentStreak,
  onClose,
}) => {
  const handleShare = async () => {
    const message = `🔥 I just completed all my habits for the day! I'm on a ${currentStreak}-day streak in FlowState. Building better habits one day at a time 💪`;
    try {
      await Share.share({ message });
    } catch {
      // user cancelled
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      transparent={false}
      onRequestClose={onClose}
    >
      <LinearGradient
        colors={[...Brand.gradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.container}
      >
        <View style={styles.content}>
          <View style={styles.iconRing}>
            <Ionicons name="flame" size={64} color="#FFFFFF" />
          </View>

          <Text style={styles.headline}>Day Complete!</Text>
          <Text style={styles.subline}>Every day counts.</Text>

          <View style={styles.streakBox}>
            <Text style={styles.streakNumber}>{currentStreak}</Text>
            <Text style={styles.streakLabel}>Day Streak</Text>
          </View>

          <Text style={styles.motivator}>
            {currentStreak === 1
              ? "You started something real. Show up again tomorrow."
              : currentStreak < 7
              ? "You're building momentum. Keep the chain alive."
              : currentStreak < 30
              ? "You're in a rhythm now. This is who you are."
              : "Elite consistency. You're in rare company."}
          </Text>

          <TouchableOpacity style={styles.shareBtn} onPress={handleShare} activeOpacity={0.85}>
            <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
            <Text style={styles.shareBtnText}>Share my streak</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.75}>
            <Text style={styles.closeBtnText}>Continue</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 32,
    width: '100%',
  },
  iconRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  headline: {
    fontSize: 40,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -1,
    textAlign: 'center',
  },
  subline: {
    fontSize: 18,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 6,
    marginBottom: 32,
    textAlign: 'center',
    fontWeight: '500',
  },
  streakBox: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 24,
    paddingHorizontal: 48,
    paddingVertical: 20,
    alignItems: 'center',
    marginBottom: 24,
  },
  streakNumber: {
    fontSize: 64,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 70,
    letterSpacing: -2,
  },
  streakLabel: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  motivator: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 40,
    fontWeight: '500',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 32,
    marginBottom: 14,
    width: '100%',
    justifyContent: 'center',
  },
  shareBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    width: '100%',
    alignItems: 'center',
  },
  closeBtnText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 16,
    fontWeight: '600',
  },
});
