import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { RADII } from '../theme/tokens';
import { SHORT_MONTHS } from '../utils/dates';

interface MonthJumpModalProps {
  visible: boolean;
  currentYear: number;
  currentMonth: number;
  onClose: () => void;
  onSelect: (year: number, month: number) => void;
  onJumpToday: () => void;
}

export function MonthJumpModal({
  visible,
  currentYear,
  currentMonth,
  onClose,
  onSelect,
  onJumpToday,
}: MonthJumpModalProps) {
  const { theme } = useTheme();
  const [pickerYear, setPickerYear] = useState(currentYear);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.wrap}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
          onPress={onClose}
        />

        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.sheetBg,
              borderColor: theme.border,
            },
          ]}
        >
          {/* Year Row */}
          <View style={styles.yearRow}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setPickerYear((y) => y - 1);
              }}
              style={[
                styles.yearBtn,
                { backgroundColor: theme.surfaceAlt },
              ]}
            >
              <ChevronLeft size={16} color={theme.textSec} strokeWidth={2} />
            </Pressable>
            <Text style={[styles.yearLabel, { color: theme.text }]}>
              {pickerYear}
            </Text>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setPickerYear((y) => y + 1);
              }}
              style={[
                styles.yearBtn,
                { backgroundColor: theme.surfaceAlt },
              ]}
            >
              <ChevronRight size={16} color={theme.textSec} strokeWidth={2} />
            </Pressable>
          </View>

          {/* 12 Month Grid */}
          <View style={styles.monthGrid}>
            {SHORT_MONTHS.map((label, idx) => {
              const m = idx + 1;
              const isSelected =
                pickerYear === currentYear && m === currentMonth;
              return (
                <Pressable
                  key={label}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onSelect(pickerYear, m);
                    onClose();
                  }}
                  style={[
                    styles.monthPill,
                    {
                      backgroundColor: isSelected
                        ? theme.ctaBg
                        : theme.surface,
                      borderColor: isSelected ? theme.ctaBg : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.monthText,
                      { color: isSelected ? theme.ctaText : theme.text },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                onJumpToday();
                onClose();
              }}
              style={[styles.todayBtn, { backgroundColor: theme.accentSoft }]}
            >
              <Text style={[styles.todayText, { color: theme.accent }]}>
                Jump to Today
              </Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={[styles.closeText, { color: theme.textMuted }]}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  yearBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearLabel: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthPill: {
    width: '31%',
    paddingVertical: 11,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  monthText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  todayBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  todayText: {
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  closeText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
