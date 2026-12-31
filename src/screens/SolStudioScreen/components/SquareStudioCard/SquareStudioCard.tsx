import React from 'react';
import {View, TouchableOpacity, Image, Alert, StyleSheet} from 'react-native';
import {observer} from 'mobx-react-lite';
import {useNavigation} from '@react-navigation/native';
import {Text, Card, IconButton} from 'react-native-paper';
import {
  ChatIcon,
  CameraIcon,
  TrashIcon,
  ShareIcon,
} from '../../../../assets/icons';
import {useTheme} from '../../../../hooks';
import {createStyles} from './styles';
import type {Studio} from '../../../../types/studio';
import {studioStore} from '../../../../store/StudioStore';
import {modelStore} from '../../../../store';
import {L10nContext} from '../../../../utils';
import {t} from '../../../../locales';
import {exportStudio} from '../../../../utils/exportUtils';
import {activateStudioWithModel} from '../../../../utils/activateStudio';
import {getContrastColor} from '../../../../utils/colorUtils';
import {getFullThumbnailUri} from '../../../../utils/imageUtils';
import {hasVideoCapability} from '../../../../utils/studio-capabilities';
import {useContext} from 'react';

interface SquareStudioCardProps {
  studio: Studio;
  onPress: () => void;
}
const cleanPrompt = (value: string) =>
  value
    .replace(/^You are\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

export const SquareStudioCard: React.FC<SquareStudioCardProps> = observer(
  ({studio, onPress}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const l10n = useContext(L10nContext);
    const navigation = useNavigation();
    const colors = studio.color || ['#333333', '#e5e5e6'];
    const missingModel =
      !!studio.defaultModel &&
      !modelStore.isModelAvailable(studio.defaultModel.id);
    const startChat = async () => {
      try {
        await activateStudioWithModel(studio, navigation as any);
      } catch (error) {
        console.error('Unable to start local AI creation:', error);
        Alert.alert('Error', 'Unable to start this AI creation.');
      }
    };
    const deleteStudio = () =>
      Alert.alert(
        l10n.studiosScreen.deleteStudio,
        t(l10n.studiosScreen.deleteStudioConfirmation, {
          studioName: studio.name,
        }),
        [
          {text: l10n.common.cancel, style: 'cancel'},
          {
            text: l10n.common.delete,
            style: 'destructive',
            onPress: () => studioStore.deleteStudio(studio.id),
          },
        ],
      );
    const shareStudio = async () => {
      try {
        await exportStudio(studio.id);
      } catch (error) {
        console.error('Unable to export creation:', error);
        Alert.alert('Share Error', 'Unable to export this creation.');
      }
    };
    const description =
      studio.description ||
      cleanPrompt(studio.systemPrompt || '') ||
      (hasVideoCapability(studio) ? 'Video AI Agent' : 'AI Assistant');
    const imageUri = studio.thumbnail_url
      ? getFullThumbnailUri(studio.thumbnail_url)
      : undefined;
    const initial = studio.name?.[0]?.toUpperCase() || 'S';
    return (
      <View style={styles.cardOuter}>
        <TouchableOpacity
          testID={`local-studio-card-${studio.id}`}
          style={styles.container}
          onPress={onPress}
          activeOpacity={0.7}>
          <Card
            elevation={0}
            style={[styles.card, [layout.s1, {borderColor: colors[1]}]]}
            contentStyle={styles.cardInner}>
            <View style={styles.cardContent}>
              <View style={[styles.thumbnail, {backgroundColor: colors[0]}]}>
                {imageUri ? (
                  <Image
                    source={{uri: imageUri}}
                    style={styles.thumbnailImage}
                    resizeMode="cover"
                  />
                ) : (
                  <Text
                    style={[
                      styles.thumbnailText,
                      {color: getContrastColor(colors[0])},
                    ]}>
                    {initial}
                  </Text>
                )}
                <TouchableOpacity style={styles.chatButton} onPress={startChat}>
                  {hasVideoCapability(studio) ? (
                    <CameraIcon
                      stroke={theme.colors.primary}
                      width={18}
                      height={18}
                    />
                  ) : (
                    <ChatIcon
                      stroke={theme.colors.primary}
                      width={18}
                      height={18}
                    />
                  )}
                </TouchableOpacity>
              </View>
              <View style={styles.content}>
                <View style={styles.header}>
                  <View style={styles.nameSection}>
                    <Text style={styles.studioName} numberOfLines={1}>
                      {studio.name}
                    </Text>
                  </View>
                  <View style={styles.headerActions}>
                    <IconButton
                      icon={() => (
                        <ShareIcon
                          stroke={theme.colors.onSurface}
                          width={16}
                          height={16}
                        />
                      )}
                      size={20}
                      style={styles.actionButton}
                      onPress={shareStudio}
                    />
                    <IconButton
                      icon={() => (
                        <TrashIcon
                          stroke={theme.colors.error}
                          width={16}
                          height={16}
                        />
                      )}
                      size={20}
                      style={styles.actionButton}
                      onPress={deleteStudio}
                    />
                  </View>
                </View>
                <View style={styles.middleContent}>
                  <Text
                    style={styles.description}
                    numberOfLines={missingModel ? 1 : 2}>
                    {description}
                  </Text>
                  {missingModel && (
                    <Text style={styles.warningText} numberOfLines={1}>
                      {
                        l10n.components.modelNotAvailable
                          .modelNotDownloadedShort
                      }
                    </Text>
                  )}
                </View>
              </View>
            </View>
          </Card>
        </TouchableOpacity>
      </View>
    );
  },
);

const layout = StyleSheet.create({
  s1: {borderWidth: 0.5},
});
