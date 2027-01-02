import {View, Keyboard, Alert} from 'react-native';

import React, {useContext, useState} from 'react';

import {observer} from 'mobx-react';
import {IconButton, useTheme} from 'react-native-paper';

import {createStyles} from './styles';
import {L10nContext} from '../../utils';
import {t} from '../../locales';

import {Menu} from '..';
import {DotsVerticalIcon, ShareIcon} from '../../assets/icons';

import {exportAllStudios} from '../../utils/exportUtils';
import {importStudios} from '../../utils/importUtils';

export const StudioHeaderRight = observer(() => {
  const theme = useTheme();
  const [menuVisible, setMenuVisible] = useState(false);

  const l10n = useContext(L10nContext);

  const styles = createStyles();

  const openMenu = () => {
    if (Keyboard.isVisible()) {
      Keyboard.dismiss();
    }
    setMenuVisible(true);
  };
  const closeMenu = () => setMenuVisible(false);

  const onPressExportAllStudios = async () => {
    try {
      await exportAllStudios();
    } catch (error) {
      console.error('Error exporting all studios:', error);
      Alert.alert('Export Error', 'Failed to export all agents.');
    }
    closeMenu();
  };

  const onPressImportStudios = async () => {
    try {
      const count = await importStudios();
      if (count > 0) {
        Alert.alert(
          'Import Success',
          t(l10n.components.studioHeaderRight.importSuccess, {
            count: count.toString(),
          }),
        );
      }
    } catch (error) {
      console.error('Error importing studios:', error);
      Alert.alert(
        'Import Error',
        l10n.components.studioHeaderRight.importError,
      );
    }
    closeMenu();
  };

  return (
    <View style={styles.container}>
      <Menu
        visible={menuVisible}
        onDismiss={closeMenu}
        anchorPosition="bottom"
        anchor={
          <IconButton
            icon={() => <DotsVerticalIcon fill={theme.colors.primary} />}
            style={styles.menuBtn}
            onPress={openMenu}
            testID="studio-menu-button"
          />
        }>
        <Menu.Item
          submenu={[
            <Menu.Item
              key="export-all"
              onPress={onPressExportAllStudios}
              label={l10n.components.studioHeaderRight.exportAllStudios}
            />,
            <Menu.Item
              key="import"
              onPress={onPressImportStudios}
              label={l10n.components.studioHeaderRight.importStudios}
            />,
          ]}
          label={l10n.components.headerRight.export}
          leadingIcon={() => <ShareIcon stroke={theme.colors.primary} />}
        />
      </Menu>
    </View>
  );
});
