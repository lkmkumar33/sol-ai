import React, {useContext} from 'react';
import {View, TouchableOpacity} from 'react-native';

import {Text} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {SearchIcon} from '../../../../assets/icons';

import {useTheme} from '../../../../hooks';
import {L10nContext} from '../../../../utils';

import {createStyles} from './styles';
import {AddStudioMenu} from '../AddStudioMenu';

export type BottomActionType = 'search' | 'add';

interface BottomActionBarProps {
  activeAction: BottomActionType;
  onActionPress: (action: BottomActionType) => void;
  onCreateStudio: (type: 'assistant' | 'roleplay' | 'video') => void;
}

interface ActionButtonProps {
  action: BottomActionType;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}

const ActionButton: React.FC<ActionButtonProps> = ({
  action,
  label,
  icon,
  onPress,
}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = createStyles(theme, insets);

  return (
    <TouchableOpacity
      style={styles.actionButton}
      onPress={onPress}
      testID={`bottom-action-${action}`}>
      <View style={styles.iconContainer}>{icon}</View>
      <Text style={styles.actionLabel}>{label}</Text>
    </TouchableOpacity>
  );
};

export const BottomActionBar: React.FC<BottomActionBarProps> = observer(
  ({onActionPress, onCreateStudio}) => {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const styles = createStyles(theme, insets);
    const l10n = useContext(L10nContext);

    const iconSize = 24;
    const iconColor = theme.colors.onSurfaceVariant;

    return (
      <View style={styles.container}>
        <View style={styles.actionBar}>
          {/* Search */}
          <ActionButton
            action="search"
            label={l10n.studiosScreen.search}
            icon={
              <SearchIcon
                stroke={iconColor}
                width={iconSize}
                height={iconSize}
              />
            }
            onPress={() => onActionPress('search')}
          />

          {/* Add Studio Menu */}
          <AddStudioMenu
            iconColor={iconColor}
            iconSize={iconSize}
            onCreateStudio={onCreateStudio}
          />
        </View>
      </View>
    );
  },
);
