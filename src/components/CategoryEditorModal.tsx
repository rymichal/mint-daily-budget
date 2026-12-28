import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import type { Category, CategoryIconKey } from '../db/types';
import { useTheme } from '../theme/ThemeContext';
import { RADII } from '../theme/tokens';
import {
  CATEGORY_ICON_KEYS,
  CategoryIcon,
  PAIRED_SWATCHES,
} from './CategoryIcons';

interface CategoryEditorModalProps {
  visible: boolean;
  category: Category | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (input: {
    name: string;
    icon: CategoryIconKey;
    colorLight: string;
    colorDark: string;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

function initialSwatchIndex(category: Category | null): number {
  if (!category) return 0;
  const idx = PAIRED_SWATCHES.findIndex(
    (s) =>
      s.light.toLowerCase() === category.colorLight.toLowerCase() ||
      s.dark.toLowerCase() === category.colorDark.toLowerCase()
  );
  return idx >= 0 ? idx : 0;
}

export function CategoryEditorModal({
  visible,
  category,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: CategoryEditorModalProps) {
  const { theme } = useTheme();
  const [name, setName] = useState(() => category?.name ?? '');
  const [icon, setIcon] = useState<CategoryIconKey>(
    () => category?.icon ?? 'tag'
  );
  const [swatchIndex, setSwatchIndex] = useState(() =>
    initialSwatchIndex(category)
  );
  const [saving, setSaving] = useState(false);

  const activeSwatch = PAIRED_SWATCHES[swatchIndex] ?? PAIRED_SWATCHES[0];
  const previewColor =
    theme.mode === 'light' ? activeSwatch.light : activeSwatch.dark;

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Category Name Needed', 'Please enter a category name.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        name: trimmed,
        icon,
        colorLight: activeSwatch.light,
        colorDark: activeSwatch.dark,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!category || !onDelete) return;
    Alert.alert(
      `Remove "${category.name}"?`,
      'This category will be archived so any past expenses using it stay intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            void onDelete(category.id).then(onClose);
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalWrap}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.sheetBg,
              borderTopColor: theme.border,
            },
          ]}
        >
          {/* Sheet Header */}
          <View style={styles.sheetHeader}>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={[styles.headerAction, { color: theme.textMuted }]}>
                Cancel
              </Text>
            </Pressable>
            <Text style={[styles.headerTitle, { color: theme.text }]}>
              {category ? 'Edit Category' : 'New Category'}
            </Text>
            {category && canDelete ? (
              <Pressable onPress={handleDelete} hitSlop={10}>
                <Text style={[styles.headerAction, { color: theme.bad }]}>
                  Remove
                </Text>
              </Pressable>
            ) : (
              <View style={styles.headerSpacer} />
            )}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetBody}
            keyboardShouldPersistTaps="handled"
          >
            {/* Preview Icon + Name Input */}
            <View style={styles.nameRow}>
              <View
                style={[
                  styles.previewCircle,
                  { backgroundColor: `${previewColor}24` },
                ]}
              >
                <CategoryIcon name={icon} size={22} color={previewColor} />
              </View>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Category name (e.g. Subscriptions)"
                placeholderTextColor={theme.textMuted}
                maxLength={28}
                returnKeyType="done"
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    color: theme.text,
                    borderColor: theme.border,
                  },
                ]}
              />
            </View>

            {/* Color Swatches */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
                COLOR
              </Text>
              <View style={styles.swatchRow}>
                {PAIRED_SWATCHES.map((swatch, idx) => {
                  const hex =
                    theme.mode === 'light' ? swatch.light : swatch.dark;
                  const active = idx === swatchIndex;
                  return (
                    <Pressable
                      key={swatch.light}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setSwatchIndex(idx);
                      }}
                      style={[
                        styles.swatchBtn,
                        { backgroundColor: hex },
                        active && {
                          borderWidth: 2.5,
                          borderColor: theme.text,
                        },
                      ]}
                    >
                      {active ? (
                        <Check
                          size={14}
                          color={theme.mode === 'light' ? '#FCFBF8' : '#161210'}
                          strokeWidth={3}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Icon Grid */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
                ICON
              </Text>
              <View style={styles.iconGrid}>
                {CATEGORY_ICON_KEYS.map((key) => {
                  const active = icon === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setIcon(key);
                      }}
                      style={[
                        styles.iconTile,
                        {
                          backgroundColor: active
                            ? `${previewColor}22`
                            : theme.surface,
                          borderColor: active ? previewColor : theme.border,
                        },
                      ]}
                    >
                      <CategoryIcon
                        name={key}
                        size={19}
                        color={active ? previewColor : theme.textSec}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Primary CTA */}
            <Pressable
              disabled={saving}
              onPress={() => void handleSave()}
              style={({ pressed }) => [
                styles.saveBtn,
                {
                  backgroundColor: theme.ctaBg,
                  opacity: saving ? 0.6 : pressed ? 0.9 : 1,
                },
              ]}
            >
              <Text style={[styles.saveText, { color: theme.ctaText }]}>
                {category ? 'Save Category' : 'Create Category'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
    maxHeight: '86%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerAction: {
    fontSize: 13,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  headerSpacer: {
    width: 44,
  },
  sheetBody: {
    gap: 18,
    paddingBottom: 8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  swatchBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  iconTile: {
    width: '17.6%',
    aspectRatio: 1,
    borderRadius: RADII.md,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    height: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
