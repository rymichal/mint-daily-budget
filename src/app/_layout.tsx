import React from 'react';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QuickAddModal } from '../components/QuickAddModal';
import { BudgetDataProvider, useBudgetData } from '../db/BudgetDataContext';
import { DATABASE_NAME, initializeDatabase } from '../db/migrations';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';

function RootNavigator() {
  const { theme } = useTheme();
  const { quickAdd } = useBudgetData();
  const modalKey = quickAdd.visible
    ? `${quickAdd.editingTransaction?.id ?? 'new'}-${quickAdd.presetDate}`
    : 'closed';

  return (
    <>
      <StatusBar style={theme.statusBarStyle} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
      <QuickAddModal key={modalKey} />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={initializeDatabase}>
        <ThemeProvider>
          <BudgetDataProvider>
            <RootNavigator />
          </BudgetDataProvider>
        </ThemeProvider>
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}
