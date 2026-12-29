import React, {useEffect} from 'react';
import {Text, View} from 'react-native';
import {observer} from 'mobx-react';

import {modelStore, uiStore} from '../../../store';
import {useTheme} from '../../../hooks';
import {
  entryId,
  resolveStudioForTopic,
} from '../../../store/onboarding/onboardingStudios';
import {OnboardingScaffold} from '../components/OnboardingScaffold';
import {OnboardingBottomBar} from '../components/OnboardingBottomBar';
import {ItalicAccentTitle} from '../components/ItalicAccentTitle';
import {DeviceInfoChip} from '../components/DeviceInfoChip';
import {ModelRadioGroup, type ModelOption} from '../components/ModelRadioGroup';
import {PipMascot} from '../illustrations/PipMascot';
import {useOnboardingHandlers} from '../useOnboardingHandlers';
import {createStyles} from './styles';

const formatSize = (bytes: number | undefined): string => {
  if (!bytes || bytes <= 0) {
    return '';
  }
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) {
    return `${gb.toFixed(1)} GB`;
  }
  return `${Math.round(bytes / (1024 * 1024))} MB`;
};

export const Onboarding6Screen: React.FC = observer(() => {
  const {l10n, goBack, finish, isFinishing} = useOnboardingHandlers(6);
  const theme = useTheme();
  const styles = createStyles(theme);
  const t = l10n.onboarding;
  const topic = uiStore.onboardingState.selectedTopic;
  const studio = resolveStudioForTopic(topic);
  const selectedId = uiStore.onboardingState.selectedModelId;

  // Pre-select the Recommended (Balanced) tier on first arrival so the
  // Download CTA is enabled immediately. Re-seed when the topic (and
  // thus the studio) changes — the previously-picked model belongs to a
  // different studio's list and would otherwise leave the radio in an
  // unselectable state. User taps after that override the seed.
  useEffect(() => {
    const inStudioList = studio.models.some(m => entryId(m) === selectedId);
    if (!inStudioList) {
      const recommended = studio.models.find(m => m.recommended);
      if (recommended) {
        uiStore.setOnboardingModelId(entryId(recommended));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio.key]);

  const canFinish = selectedId !== null && !isFinishing;
  const isDownloaded = (id: string): boolean =>
    !!modelStore.models.find(m => m.id === id)?.isDownloaded;
  const options: ModelOption[] = studio.models.map(entry => {
    const id = entryId(entry);
    const sizeSegment = formatSize(entry.sizeBytes);
    const downloaded = isDownloaded(id);
    const segments = [entry.displayName];
    if (sizeSegment) {
      segments.push(sizeSegment);
    }
    if (downloaded) {
      segments.push(t.screen6.downloaded);
    }
    return {
      id,
      title: t.screen6.modelTier[entry.tier],
      subtitle: segments.join(' · '),
      recommended: entry.recommended,
    };
  });
  const pickedEntry = selectedId
    ? studio.models.find(m => entryId(m) === selectedId)
    : undefined;
  const pickedDownloaded = selectedId ? isDownloaded(selectedId) : false;
  const sizeLabel = formatSize(pickedEntry?.sizeBytes);
  const studioBody = t.screen6.studio[studio.key].body;
  const primaryLabel = pickedDownloaded
    ? t.screen6.useTemplate.replace('{{name}}', studio.name)
    : sizeLabel
      ? t.screen6.ctaTemplate
          .replace('{{name}}', studio.name)
          .replace('{{size}}', sizeLabel)
      : t.screen6.cta.replace('{{name}}', studio.name);
  const subtitle = t.screen6.subtitleTemplate.replace('{{name}}', studio.name);
  return (
    <OnboardingScaffold
      step={6}
      layout="top"
      content={
        <>
          <View style={styles.header}>
            <PipMascot width={66} />
            <ItalicAccentTitle title={studio.name} align="center" />
            <Text style={styles.studioBody}>{studioBody}</Text>
          </View>
          <DeviceInfoChip
            ramSuffix={t.screen6.deviceRamSuffix}
            freeSuffix={t.screen6.deviceFreeSuffix}
          />
          <View style={styles.options}>
            <Text style={styles.subtitle}>{subtitle}</Text>
            <ModelRadioGroup
              options={options}
              selectedId={selectedId}
              recommendedBadgeLabel={t.screen6.recommended}
              onSelect={id => uiStore.setOnboardingModelId(id)}
            />
          </View>
        </>
      }
      bottomBar={
        <OnboardingBottomBar
          primaryLabel={primaryLabel}
          primaryGlyph={pickedDownloaded ? 'arrow-right' : 'download'}
          primaryGlyphPosition={pickedDownloaded ? 'trailing' : 'leading'}
          primaryDisabled={!canFinish}
          onPrimary={finish}
          onBack={goBack}
          backAccessibilityLabel={t.back}
        />
      }
    />
  );
});
