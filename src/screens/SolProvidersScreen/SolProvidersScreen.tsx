import React from 'react';
import {ScrollView, StyleSheet} from 'react-native';
import {useTheme} from 'react-native-paper';
import {CosmicScreenHeader} from '../../components/CosmicScreenHeader';
import {CloudProvidersSettings} from '../../components/CloudProvidersSettings';

export const SolProvidersScreen: React.FC = () => {
  const theme = useTheme();
  return (
    <ScrollView
      style={[layout.s1, {backgroundColor: theme.colors.background}]}
      contentContainerStyle={styles.content}>
      <CosmicScreenHeader
        eyebrow="CLOUD INTELLIGENCE"
        title="AI Providers"
        description="Connect cloud models and manage the services available to Sol. Your provider settings stay separate from on-device models."
        icon="☁"
      />
      <CloudProvidersSettings />
    </ScrollView>
  );
};
const styles = StyleSheet.create({
  content: {padding: 16, paddingBottom: 32},
});

const layout = StyleSheet.create({
  s1: {flex: 1},
});
