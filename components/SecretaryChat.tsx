import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Brand, Colors } from '@/constants/theme';
import { Task } from '@/utils/storage';
import { StorageService } from '@/utils/storage';
import { generateTaskId } from '@/utils/cloudSync';
import { scheduleTaskNotification, requestNotificationPermissions } from '@/utils/notifications';
import { processSecretaryQuery } from '@/utils/aiSecretary';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.72;

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface SecretaryChatProps {
  visible: boolean;
  onClose: () => void;
  tasks: Task[];
  colors: (typeof Colors)['light'];
  isDark: boolean;
  onTaskCreated: () => void;
}

const QUICK_ACTIONS = [
  { label: 'Plan my day', icon: 'sunny-outline' as const },
  { label: "What's most urgent?", icon: 'flash-outline' as const },
  { label: 'Add a task', icon: 'add-circle-outline' as const },
];

function BoldText({ text, style }: { text: string; style: object }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={style}>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <Text key={i} style={{ fontWeight: '700' }}>
              {part.slice(2, -2)}
            </Text>
          );
        }
        return part;
      })}
    </Text>
  );
}

let msgCounter = 0;
function nextId(): string {
  msgCounter += 1;
  return `msg-${msgCounter}`;
}

export function SecretaryChat({
  visible,
  onClose,
  tasks,
  colors,
  isDark,
  onTaskCreated,
}: SecretaryChatProps) {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [awaitingTaskConfirm, setAwaitingTaskConfirm] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const inputRef = useRef<TextInput>(null);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning!' : hour < 17 ? 'Good afternoon!' : 'Good evening!';

  useEffect(() => {
    if (visible) {
      if (messages.length === 0) {
        setMessages([
          {
            id: nextId(),
            role: 'assistant',
            text: `${greeting} I'm Alex, your AI secretary. I can plan your day, surface urgent tasks, or add new to-dos from a quick description. What do you need?`,
          },
        ]);
      }
      Animated.spring(slideAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 68,
        friction: 12,
      }).start();
    } else {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 68,
        friction: 12,
      }).start();
    }
  }, [visible]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    }
  }, [messages]);

  const addMessage = useCallback((msg: Omit<Message, 'id'>) => {
    setMessages(prev => [...prev, { ...msg, id: nextId() }]);
  }, []);

  const handleSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isThinking) return;

      setInput('');
      addMessage({ role: 'user', text: trimmed });
      setIsThinking(true);

      await new Promise(r => setTimeout(r, 420));

      try {
        const response = processSecretaryQuery(trimmed, tasks, new Date());

        if (response.action === 'create_task' && response.parsedTask) {
          const newTask: Task = {
            id: generateTaskId(),
            name: response.parsedTask.name,
            description: '',
            scheduledTime: response.parsedTask.scheduledTime,
            repeatDays: [],
            createdAt: new Date().toISOString(),
            completedDates: [],
            type: 'todo',
            dueDate: response.parsedTask.dueDate,
            priority: response.parsedTask.priority,
            energy: 'medium',
            estimateMinutes: response.parsedTask.estimateMinutes,
          };

          await StorageService.addTask(newTask);
          await requestNotificationPermissions();
          await scheduleTaskNotification(newTask);
          onTaskCreated();
        }

        addMessage({ role: 'assistant', text: response.text });
      } catch {
        addMessage({
          role: 'assistant',
          text: "Something went wrong — try again or add the task manually.",
        });
      } finally {
        setIsThinking(false);
      }
    },
    [tasks, isThinking, addMessage, onTaskCreated]
  );

  const handleQuickAction = useCallback(
    (label: string) => {
      if (label === 'Add a task') {
        inputRef.current?.focus();
        return;
      }
      handleSend(label);
    },
    [handleSend]
  );

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [SHEET_HEIGHT, 0],
  });

  const sheetBg = isDark ? Brand.darkElevated : '#FFFFFF';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.kavWrapper}
          keyboardVerticalOffset={0}
        >
          <Animated.View
            style={[
              styles.sheet,
              { backgroundColor: sheetBg, height: SHEET_HEIGHT, transform: [{ translateY }] },
            ]}
          >
            {/* Handle */}
            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: colors.icon + '40' }]} />
            </View>

            {/* Header */}
            <View style={[styles.header, { borderBottomColor: colors.icon + '18' }]}>
              <LinearGradient
                colors={[Brand.purple, Brand.primary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.alexAvatar}
              >
                <Ionicons name="sparkles" size={16} color="#FFFFFF" />
              </LinearGradient>
              <View style={styles.headerText}>
                <Text style={[styles.headerName, { color: colors.text }]}>Alex</Text>
                <Text style={[styles.headerSub, { color: colors.icon }]}>AI Secretary</Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={22} color={colors.icon} />
              </TouchableOpacity>
            </View>

            {/* Messages */}
            <ScrollView
              ref={scrollRef}
              style={styles.messages}
              contentContainerStyle={styles.messagesContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {messages.map(msg => (
                <View
                  key={msg.id}
                  style={[
                    styles.bubble,
                    msg.role === 'user'
                      ? [styles.bubbleUser, { backgroundColor: Brand.primary }]
                      : [styles.bubbleAssistant, { backgroundColor: isDark ? Brand.darkSurface : colors.background, borderColor: colors.icon + '18' }],
                  ]}
                >
                  {msg.role === 'assistant' ? (
                    <BoldText
                      text={msg.text}
                      style={[styles.bubbleText, { color: colors.text }]}
                    />
                  ) : (
                    <Text style={[styles.bubbleText, { color: '#FFFFFF' }]}>{msg.text}</Text>
                  )}
                </View>
              ))}

              {isThinking && (
                <View
                  style={[
                    styles.bubble,
                    styles.bubbleAssistant,
                    { backgroundColor: isDark ? Brand.darkSurface : colors.background, borderColor: colors.icon + '18' },
                  ]}
                >
                  <Text style={[styles.bubbleText, { color: colors.icon }]}>Alex is thinking…</Text>
                </View>
              )}

              {messages.length <= 1 && !isThinking && (
                <View style={styles.quickActions}>
                  {QUICK_ACTIONS.map(action => (
                    <TouchableOpacity
                      key={action.label}
                      style={[
                        styles.quickChip,
                        { backgroundColor: isDark ? Brand.darkSurface : colors.background, borderColor: Brand.primary + '35' },
                      ]}
                      onPress={() => handleQuickAction(action.label)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name={action.icon} size={14} color={Brand.primary} />
                      <Text style={[styles.quickChipText, { color: colors.text }]}>{action.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </ScrollView>

            {/* Input row */}
            <View
              style={[
                styles.inputRow,
                {
                  backgroundColor: sheetBg,
                  borderTopColor: colors.icon + '18',
                  paddingBottom: insets.bottom + 8,
                },
              ]}
            >
              <TextInput
                ref={inputRef}
                style={[
                  styles.input,
                  {
                    backgroundColor: isDark ? Brand.darkSurface : colors.background,
                    color: colors.text,
                    borderColor: colors.icon + '25',
                  },
                ]}
                value={input}
                onChangeText={setInput}
                placeholder="Add a task or ask a question…"
                placeholderTextColor={colors.icon}
                returnKeyType="send"
                onSubmitEditing={() => handleSend(input)}
                multiline={false}
              />
              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  { backgroundColor: input.trim() ? Brand.primary : colors.icon + '30' },
                ]}
                onPress={() => handleSend(input)}
                disabled={!input.trim() || isThinking}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  kavWrapper: {
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: 1,
  },
  alexAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  headerName: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  closeBtn: {
    padding: 4,
  },
  messages: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  bubbleAssistant: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
  },
  quickActions: {
    gap: 8,
    marginTop: 4,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  quickChipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 44,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
