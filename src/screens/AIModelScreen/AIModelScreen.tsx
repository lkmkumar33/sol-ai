import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useTheme} from '../../hooks';
import {CosmicScreenHeader} from '../../components/CosmicScreenHeader';
import {CloudProvidersSettings} from '../../components/CloudProvidersSettings';
import {ModelsScreen} from '../ModelsScreen';

type ModelMode = 'local' | 'cloud';

/** Unified entry point for local models and manually configured cloud APIs. */
export const AIModelScreen: React.FC = () => {
  const theme = useTheme();
  const [mode, setMode] = useState<ModelMode>('local');
  const styles = createStyles(theme);

  return (
    <View style={styles.root}>
      <CosmicScreenHeader
        eyebrow="MODEL CONTROL"
        title="AI Model"
        description="Choose a local model or connect your own cloud API."
        icon="◈"
      />
      <View style={styles.switcher} accessibilityRole="tablist">
        {(['local', 'cloud'] as const).map(item => {
          const active = mode === item;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{selected: active}}
              onPress={() => setMode(item)}
              style={[styles.tab, active && styles.activeTab]}>
              <Text style={[styles.tabText, active && styles.activeTabText]}>
                {item === 'local' ? 'Local models' : 'Cloud APIs'}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.content}>
        {mode === 'local' ? <ModelsScreen /> : <CloudProvidersSettings />}
      </View>
    </View>
  );
};

const createStyles = (theme: ReturnType<typeof useTheme>) =>
  StyleSheet.create({
    root: {flex: 1, backgroundColor: theme.colors.background},
    switcher: {
      flexDirection: 'row',
      marginHorizontal: 16,
      marginTop: 4,
      marginBottom: 12,
      padding: 4,
      borderRadius: 14,
      backgroundColor: theme.colors.elevation.level2,
      gap: 4,
    },
    tab: {
      flex: 1,
      minHeight: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
    },
    activeTab: {backgroundColor: theme.colors.primary},
    tabText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.onSurfaceVariant,
    },
    activeTabText: {color: theme.colors.onPrimary},
    content: {flex: 1},
  });
