import React from 'react';
import {StyleSheet} from 'react-native';
import {NavigationContext} from '@react-navigation/native';
import {Button, Card} from 'react-native-paper';

import {OfflineKnowledgeManager} from '../../components/OfflineKnowledgeManager';
import {ROUTES} from '../../utils/navigationConstants';

/** Role-play, saved knowledge and benchmark, reached from Settings. */
export const WorkspaceCard: React.FC = () => {
  // Read from context so Settings still renders without a navigator.
  const navigation = React.useContext(NavigationContext);
  const open = (route: string) => navigation?.navigate(route as never);

  return (
    <>
      <Card elevation={0} style={styles.card}>
        <Card.Title title="Role-play and tools" />
        <Card.Content style={styles.buttons}>
          <Button
            testID="open-role-play"
            mode="contained-tonal"
            onPress={() => open(ROUTES.SOL_STUDIO)}>
            Role-play models (Sol Studio)
          </Button>
          <Button
            testID="open-benchmark"
            mode="outlined"
            onPress={() => open(ROUTES.BENCHMARK)}>
            Benchmark
          </Button>
        </Card.Content>
      </Card>
      <OfflineKnowledgeManager />
    </>
  );
};

const styles = StyleSheet.create({
  card: {marginVertical: 8},
  buttons: {gap: 8},
});
