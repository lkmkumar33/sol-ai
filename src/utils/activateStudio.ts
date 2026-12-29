import {Alert} from 'react-native';

import {chatSessionStore, modelStore} from '../store';
import {ROUTES} from './navigationConstants';
import type {Studio} from '../types/studio';
import type {Model} from './types';

interface NavigationLike {
  navigate: (route: string) => void;
}

const loadStudioDefaultModel = async (localStudio: Studio) => {
  const studioDefaultModel = modelStore.availableModels.find(
    m => m.id === localStudio.defaultModel?.id,
  );
  if (!studioDefaultModel) {
    return;
  }
  if (!modelStore.activeModel) {
    await modelStore.selectModel(studioDefaultModel);
  } else if (studioDefaultModel.id !== modelStore.activeModelId) {
    Alert.alert(
      'Switch Model?',
      `Switch to "${studioDefaultModel.name}" for this agent?`,
      [
        {text: 'Keep Current', style: 'cancel'},
        {
          text: 'Switch',
          onPress: () => {
            modelStore.selectModel(studioDefaultModel);
          },
        },
      ],
    );
  }
};

export const activateStudioWithModel = async (
  localStudio: Studio,
  navigation: NavigationLike,
  model?: Model,
): Promise<void> => {
  if (model) {
    await modelStore.selectModel(model);
    await chatSessionStore.setActiveStudio(localStudio.id);
  } else {
    await chatSessionStore.setActiveStudio(localStudio.id);
    await loadStudioDefaultModel(localStudio);
  }
  navigation.navigate(ROUTES.CHAT);
};
