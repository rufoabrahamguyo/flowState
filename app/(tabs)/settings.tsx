import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { useRouter, Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { AuthService, getAuthErrorMessage, User } from '@/utils/auth';
import { logger } from '@/utils/logger';
import { Validation } from '@/utils/validation';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { CalendarConnect } from '@/components/CalendarConnect';
import { PRO_PRICE_MONTHLY } from '@/constants/subscription';
import { LinearGradient } from 'expo-linear-gradient';

export default function SettingsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [user, setUser] = useState<User | null>(null);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const { isPro, proExpiresAt } = useSubscription();

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    const currentUser = await AuthService.getCurrentUser();
    if (currentUser) {
      setUser(currentUser);
      setUsername(currentUser.username);
      setEmail(currentUser.email);
      setPhotoUri(currentUser.photoUri);
    }
  };

  const pickImage = async () => {
    // Request permission to access media library
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please grant permission to access your photos.');
      return;
    }

    // Launch image picker
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  };

  const handleSave = async () => {
    if (!username.trim()) {
      Alert.alert('Error', 'Username cannot be empty');
      return;
    }

    if (!email.trim()) {
      Alert.alert('Error', 'Email cannot be empty');
      return;
    }

    // Validate email format
    if (!Validation.isValidEmail(email)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    // Validate username format
    if (!Validation.isValidUsername(username)) {
      Alert.alert('Error', 'Username must be 3-20 characters and contain only letters, numbers, underscores, or hyphens');
      return;
    }

    if (!user) {
      Alert.alert('Error', 'User not found');
      return;
    }

    setLoading(true);

    try {
      const updatedUser: User = {
        ...user,
        username: Validation.sanitizeString(username.trim(), 20),
        email: Validation.sanitizeString(email.trim()),
        photoUri: photoUri,
      };

      const { cloudSynced } = await AuthService.setCurrentUser(updatedUser);
      const refreshedUser = await AuthService.getCurrentUser();
      if (refreshedUser) {
        setUser(refreshedUser);
        setUsername(refreshedUser.username);
        setPhotoUri(refreshedUser.photoUri);
      } else {
        setUser(updatedUser);
      }
      setEditing(false);

      if (cloudSynced) {
        Alert.alert('Success', 'Profile updated successfully');
      } else {
        Alert.alert(
          'Profile saved',
          __DEV__
            ? 'Saved locally. To sync to cloud, configure Supabase.'
            : 'Your profile has been saved on this device.'
        );
      }
    } catch (error) {
      Alert.alert('Error', getAuthErrorMessage(error));
      logger.error('Error updating profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    if (user) {
      setUsername(user.username);
      setEmail(user.email);
      setPhotoUri(user.photoUri);
    }
    setEditing(false);
  };

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await AuthService.signOut();
            router.replace('/login');
          },
        },
      ]
    );
  };

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
          <View style={styles.placeholder} />
        </View>
        <View style={styles.centerContent}>
          <Text style={[styles.errorText, { color: colors.icon }]}>User not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
        {editing ? (
          <TouchableOpacity onPress={handleCancel} style={styles.cancelButton}>
            <Text style={[styles.cancelButtonText, { color: colors.icon }]}>Cancel</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.placeholder} />
        )}
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.contentContainer}>
        {/* Profile Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Profile</Text>
          
          <View style={styles.profileCard}>
            <TouchableOpacity
              onPress={editing ? pickImage : undefined}
              disabled={!editing}
              style={styles.avatarContainer}
            >
              <View style={[styles.avatar, { backgroundColor: colors.tint + '20' }]}>
                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.avatarImage}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={[styles.avatarText, { color: colors.tint }]}>
                    {username.charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>
              {editing && (
                <View style={[styles.editPhotoBadge, { backgroundColor: colors.tint }]}>
                  <Ionicons name="camera" size={16} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>
            <Text style={[styles.profileName, { color: colors.text }]}>{username}</Text>
            <Text style={[styles.profileEmail, { color: colors.icon }]}>{email}</Text>
            {editing && (
              <TouchableOpacity
                onPress={pickImage}
                style={[styles.changePhotoButton, { borderColor: colors.icon + '40' }]}
              >
                <Ionicons name="image-outline" size={18} color={colors.text} />
                <Text style={[styles.changePhotoText, { color: colors.text }]}>
                  Change Photo
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.form}>
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Username</Text>
              {editing ? (
                <TextInput
                  style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.icon + '40' }]}
                  placeholder="Username"
                  placeholderTextColor={colors.icon}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  editable={!loading}
                />
              ) : (
                <View style={[styles.displayField, { backgroundColor: colors.background + '80', borderColor: colors.icon + '20' }]}>
                  <Text style={[styles.displayText, { color: colors.text }]}>{username}</Text>
                </View>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Email</Text>
              {editing ? (
                <TextInput
                  style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.icon + '40' }]}
                  placeholder="Email"
                  placeholderTextColor={colors.icon}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  editable={!loading}
                />
              ) : (
                <View style={[styles.displayField, { backgroundColor: colors.background + '80', borderColor: colors.icon + '20' }]}>
                  <Text style={[styles.displayText, { color: colors.text }]}>{email}</Text>
                </View>
              )}
            </View>

            {editing ? (
              <TouchableOpacity
                style={[styles.saveButton, { backgroundColor: Brand.primary }]}
                onPress={handleSave}
                disabled={loading}
              >
                <Text style={styles.saveButtonText}>
                  {loading ? 'Saving...' : 'Save Changes'}
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.editButton, { borderColor: colors.icon + '40' }]}
                onPress={() => setEditing(true)}
              >
                <Ionicons name="create-outline" size={20} color={colors.text} />
                <Text style={[styles.editButtonText, { color: colors.text }]}>Edit Profile</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Pro Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>FlowState Pro</Text>
          {isPro ? (
            <View style={[styles.proCard, { borderColor: Brand.cyan + '40' }]}>
              <Ionicons name="diamond" size={24} color={Brand.cyan} />
              <View style={styles.proCopy}>
                <Text style={[styles.proTitle, { color: colors.text }]}>Pro Active</Text>
                {proExpiresAt && (
                  <Text style={[styles.proExpiry, { color: colors.icon }]}>
                    Renews {new Date(proExpiresAt).toLocaleDateString()}
                  </Text>
                )}
              </View>
              <TouchableOpacity onPress={() => router.push('/paywall' as Href)}>
                <Text style={[styles.manageLink, { color: Brand.primary }]}>Manage</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity onPress={() => router.push('/paywall' as Href)} activeOpacity={0.9}>
              <LinearGradient
                colors={Brand.gradientShort as unknown as [string, string]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.upgradeCard}
              >
                <Ionicons name="sparkles" size={24} color="#FFFFFF" />
                <View style={styles.proCopy}>
                  <Text style={styles.upgradeTitle}>Upgrade to Pro</Text>
                  <Text style={styles.upgradeDesc}>
                    AI planner, calendar sync & more — ${PRO_PRICE_MONTHLY.toFixed(2)}/mo
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>

        {/* Integrations */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Integrations</Text>
          <CalendarConnect
            colors={colors}
            onUpgrade={() => router.push('/paywall' as Href)}
          />
        </View>

        {/* Account Info Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Account Information</Text>
          
          <View style={[styles.infoCard, { backgroundColor: colors.background, borderColor: colors.icon + '20' }]}>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.icon }]}>Member since</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {new Date(user.createdAt).toLocaleDateString('en-US', { 
                  month: 'long', 
                  year: 'numeric' 
                })}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.icon }]}>Current Streak</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {user.currentStreak} days
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.icon }]}>Best Streak</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {user.bestStreak} days
              </Text>
            </View>
          </View>
        </View>

        {/* Actions Section */}
        <View style={styles.section}>
          <TouchableOpacity
            style={[styles.logoutButton, { borderColor: colors.icon + '40' }]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={20} color="#FF3B30" />
            <Text style={[styles.logoutButtonText, { color: '#FF3B30' }]}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 60 : 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.1)',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  placeholder: {
    width: 32,
  },
  cancelButton: {
    padding: 4,
  },
  cancelButtonText: {
    fontSize: 16,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 16,
  },
  profileCard: {
    alignItems: 'center',
    padding: 24,
    marginBottom: 24,
    borderRadius: 16,
    backgroundColor: 'rgba(58, 134, 255, 0.1)',
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 12,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 32,
    fontWeight: 'bold',
  },
  editPhotoBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  changePhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginTop: 12,
    gap: 6,
  },
  changePhotoText: {
    fontSize: 14,
    fontWeight: '500',
  },
  profileName: {
    fontSize: 24,
    fontWeight: '600',
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 14,
  },
  form: {
    marginTop: 8,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
  },
  displayField: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  displayText: {
    fontSize: 16,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 8,
    marginTop: 8,
  },
  editButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  infoCard: {
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  infoLabel: {
    fontSize: 14,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 8,
    marginTop: 8,
  },
  logoutButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  proCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  proCopy: { flex: 1 },
  proTitle: { fontSize: 16, fontWeight: '700' },
  proExpiry: { fontSize: 13, marginTop: 2 },
  manageLink: { fontSize: 14, fontWeight: '600' },
  upgradeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 18,
    gap: 12,
  },
  upgradeTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  upgradeDesc: { color: '#FFFFFFCC', fontSize: 13, marginTop: 2 },
});
