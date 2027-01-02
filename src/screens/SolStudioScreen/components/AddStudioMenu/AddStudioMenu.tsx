import React, {useState, useContext} from 'react';
import {View, TouchableOpacity} from 'react-native';
import {Text} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {PlusIcon} from '../../../../assets/icons';
import {Menu} from '../../../../components/Menu';

import {useTheme} from '../../../../hooks';
import {L10nContext} from '../../../../utils';
import {createStyles} from './styles';

interface AddStudioMenuProps {
  iconColor: string;
  iconSize: number;
  onCreateStudio: (type: 'assistant' | 'roleplay' | 'video') => void;
}

export const AddStudioMenu: React.FC<AddStudioMenuProps> = observer(
  ({iconColor, iconSize, onCreateStudio}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const l10n = useContext(L10nContext);
    const [menuVisible, setMenuVisible] = useState(false);

    const openMenu = () => setMenuVisible(true);
    const closeMenu = () => setMenuVisible(false);

    const handleCreateAssistant = () => {
      closeMenu();
      onCreateStudio('assistant');
    };

    const handleCreateRoleplay = () => {
      closeMenu();
      onCreateStudio('roleplay');
    };

    const handleCreateVideo = () => {
      closeMenu();
      onCreateStudio('video');
    };

    return (
      <Menu
        visible={menuVisible}
        onDismiss={closeMenu}
        anchorPosition="top"
        anchor={
          <TouchableOpacity
            style={styles.addButton}
            onPress={openMenu}
            testID="bottom-action-add">
            <View style={styles.iconContainer}>
              <PlusIcon stroke={iconColor} width={iconSize} height={iconSize} />
            </View>
            <Text style={styles.actionLabel}>
              {l10n.studiosScreen.addStudio}
            </Text>
          </TouchableOpacity>
        }>
        <Menu.Item
          icon="account"
          onPress={handleCreateAssistant}
          label={l10n.studiosScreen.assistant}
        />
        <Menu.Item
          icon="drama-masks"
          onPress={handleCreateRoleplay}
          label={l10n.studiosScreen.roleplay}
        />
        <Menu.Item
          icon="video"
          onPress={handleCreateVideo}
          label={l10n.studiosScreen.video}
        />
      </Menu>
    );
  },
);
