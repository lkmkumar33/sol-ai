import React from 'react';
import {StyleSheet, View} from 'react-native';
import {Text} from 'react-native-paper';

/** Compact shared heading used by the premium Sol AI workspace screens. */
export const CosmicScreenHeader: React.FC<{
  eyebrow: string;
  title: string;
  description: string;
  icon?: string;
}> = ({eyebrow, title, description, icon = '✦'}) => (
  <View style={styles.wrap}>
    <View style={styles.topLine}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text>
    </View>
    <Text variant="headlineSmall" style={styles.title}>
      {title}
    </Text>
    <Text variant="bodyMedium" style={styles.description}>
      {description}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#0B0F1F',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 7,
  },
  topLine: {flexDirection: 'row', alignItems: 'center', gap: 8},
  icon: {color: '#FFC857', fontSize: 16},
  eyebrow: {
    color: '#6FD3FF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  title: {color: '#F6F7FB', fontWeight: '800', letterSpacing: -0.4},
  description: {color: '#98A0B5', lineHeight: 21},
});
