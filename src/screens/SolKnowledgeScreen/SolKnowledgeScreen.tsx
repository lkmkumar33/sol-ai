import React from 'react';
import {ScrollView, StyleSheet} from 'react-native';
import {useTheme} from 'react-native-paper';
import {CosmicScreenHeader} from '../../components/CosmicScreenHeader';
import {OfflineKnowledgeManager} from '../../components/OfflineKnowledgeManager';

export const SolKnowledgeScreen: React.FC = () => {
  const theme = useTheme();
  return (
    <ScrollView
      style={[layout.s1, {backgroundColor: theme.colors.background}]}
      contentContainerStyle={styles.content}>
      <CosmicScreenHeader
        eyebrow="PERSONAL CONTEXT"
        title="Knowledge & Memory"
        description="Manage your imported knowledge and saved memories independently from chat history."
        icon="✧"
      />
      <OfflineKnowledgeManager />
    </ScrollView>
  );
};
const styles = StyleSheet.create({
  content: {padding: 16, paddingBottom: 32},
});

const layout = StyleSheet.create({
  s1: {flex: 1},
});
