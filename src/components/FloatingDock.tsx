import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Tabs } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Calendar, PieChart, Plus, Settings } from 'lucide-react-native';
import { useBudgetData } from '../db/BudgetDataContext';
import { useTheme } from '../theme/ThemeContext';
import { RADII } from '../theme/tokens';

type FloatingDockProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

const TAB_META: Record<
  string,
  {
    label: string;
    Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  }
> = {
  index: { label: 'Calendar', Icon: Calendar },
  budget: { label: 'Budget', Icon: PieChart },
  settings: { label: 'Settings', Icon: Settings },
};

export function FloatingDock({
  state,
  emitter,
  navigateToTab,
  insets,
}: FloatingDockProps) {
  const { theme } = useTheme();
  const { openQuickAdd } = useBudgetData();

  const handleTabPress = (routeKey: string, isFocused: boolean) => {
    void Haptics.selectionAsync();
    const event = emitter.emit({
      type: 'tabPress',
      target: routeKey,
      canPreventDefault: true,
    });
    if (!isFocused && !event.defaultPrevented) {
      navigateToTab(routeKey);
    }
  };

  const handleQuickAdd = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    openQuickAdd();
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          paddingBottom: Math.max(insets.bottom, 12) + 4,
        },
      ]}
    >
      <View
        style={[
          styles.dock,
          {
            backgroundColor: theme.dockBg,
            borderColor: theme.cardBorder,
            shadowColor: theme.mode === 'light' ? '#302214' : '#000000',
            shadowOpacity: theme.mode === 'light' ? 0.14 : 0.45,
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const meta = TAB_META[route.name] ?? {
            label: route.name,
            Icon: Calendar,
          };
          const Icon = meta.Icon;
          const tint = isFocused ? theme.dockActiveText : theme.textMuted;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={meta.label}
              onPress={() => handleTabPress(route.key, isFocused)}
              style={({ pressed }) => [
                styles.tabBtn,
                isFocused && { backgroundColor: theme.dockActive },
                pressed && { transform: [{ scale: 0.96 }] },
              ]}
            >
              <Icon size={19} color={tint} strokeWidth={2} />
              {isFocused ? (
                <Text style={[styles.tabLabel, { color: tint }]}>
                  {meta.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add Expense"
        onPress={handleQuickAdd}
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: theme.fabBg,
            shadowColor: theme.mode === 'light' ? '#302214' : '#000000',
            shadowOpacity: theme.mode === 'light' ? 0.2 : 0.45,
          },
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <Plus size={22} color={theme.fabText} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    padding: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    ...Platform.select({
      android: { elevation: 8 },
      ios: {
        shadowOffset: { width: 0, height: 10 },
        shadowRadius: 24,
      },
    }),
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      android: { elevation: 8 },
      ios: {
        shadowOffset: { width: 0, height: 10 },
        shadowRadius: 20,
      },
    }),
  },
});
