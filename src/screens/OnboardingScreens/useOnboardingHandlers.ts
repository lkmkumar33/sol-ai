import {useCallback, useContext, useEffect, useRef, useState} from 'react';
import {useNavigation} from '@react-navigation/native';

import {uiStore, studioStore, modelStore} from '../../store';
import {L10nContext} from '../../utils';
import {ROUTES} from '../../utils/navigationConstants';
import {
  entryId,
  resolveStudioForTopic,
} from '../../store/onboarding/onboardingStudios';
import type {Studio} from '../../types/studio';
import type {OnboardingStep, TopicKey} from '../../store/onboarding/types';

/**
 * Per-screen onboarding helpers: mark `currentStep` on mount, expose
 * `goNext` / `goBack` / `skip` / `finish` / `selectTopic` that route through
 * the single-writer methods on `uiStore` (and, on finish, materialise the
 * topic-matched local studio, bind the picked model, and kick off the download
 * via `modelStore`).
 */
export const useOnboardingHandlers = (step: OnboardingStep) => {
  const navigation = useNavigation<any>();
  const l10n = useContext(L10nContext);
  // In-flight guard for finish(). useRef gives the synchronous early-exit
  // (a re-entrant call before React commits the next render returns
  // immediately); useState drives the disabled-CTA UI.
  const finishingRef = useRef(false);
  const [isFinishing, setIsFinishing] = useState(false);

  useEffect(() => {
    uiStore.setOnboardingStep(step);
  }, [step]);

  const skip = useCallback(() => {
    uiStore.completeOnboarding({
      topic: uiStore.onboardingState.selectedTopic,
      modelId: null,
    });
  }, []);

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [navigation]);

  const goTo = useCallback(
    (name: string) => {
      navigation.navigate(name);
    },
    [navigation],
  );

  const next = useCallback(() => {
    const map: Record<OnboardingStep, string | null> = {
      1: ROUTES.ONBOARDING.STEP_2,
      2: ROUTES.ONBOARDING.STEP_3,
      3: ROUTES.ONBOARDING.STEP_4,
      4: ROUTES.ONBOARDING.STEP_5,
      5: ROUTES.ONBOARDING.STEP_6,
      6: null,
    };
    const target = map[step];
    if (target) {
      goTo(target);
    }
  }, [step, goTo]);

  // Screen-5 chip tap: write topic + navigate in the same handler
  // (single forward control — there is no Continue button on screen 5).
  const selectTopic = useCallback(
    (key: TopicKey | null) => {
      uiStore.setOnboardingTopic(key);
      goTo(ROUTES.ONBOARDING.STEP_6);
    },
    [goTo],
  );

  const finish = useCallback(async () => {
    if (finishingRef.current) {
      return;
    }
    finishingRef.current = true;
    setIsFinishing(true);
    try {
      const modelId = uiStore.onboardingState.selectedModelId;
      const topic = uiStore.onboardingState.selectedTopic;
      if (!modelId) {
        uiStore.completeOnboarding({topic, modelId: null});
        return;
      }
      const studioDef = resolveStudioForTopic(topic);
      const entry = studioDef.models.find(m => entryId(m) === modelId);
      const picked = entry
        ? await modelStore.registerOnboardingStudioModel(entry)
        : undefined;
      const greeting = studioDef.greeting
        ? {
            text: studioDef.greeting.text,
            suggestedPrompts: [...studioDef.greeting.suggestedPrompts],
          }
        : undefined;
      const existing = studioStore.studios.find(
        p => p.name === studioDef.name && p.source === 'local',
      );
      if (existing) {
        // Pip is auto-created at boot (back-compat); other topic studios
        // may already exist if the user replays onboarding. In both
        // cases, rebind the picked model and refresh the curated
        // greeting if the studio has one.
        if (picked) {
          await studioStore.updateStudio(existing.id, {
            defaultModel: picked,
            ...(greeting ? {greeting} : {}),
          });
        }
      } else {
        // First time finishing with this topic — materialise the studio.
        const studioData: Omit<Studio, 'id' | 'created_at' | 'updated_at'> = {
          type: 'local',
          name: studioDef.name,
          description: studioDef.description,
          systemPrompt: studioDef.systemPrompt,
          isSystemPromptChanged: false,
          useAIPrompt: false,
          defaultModel: picked,
          parameters: {},
          parameterSchema: [],
          capabilities: {},
          color: studioDef.color,
          source: 'local',
          ...(greeting ? {greeting} : {}),
        };
        await studioStore.createStudio(studioData);
      }
      uiStore.completeOnboarding({topic, modelId: picked?.id ?? null});
      if (picked) {
        // Fire-and-forget. checkSpaceAndDownload returns cleanly on user
        // cancel (DownloadCancelledError is swallowed there) and re-throws
        // genuine failures, which surface through `modelStore.downloadError`
        // for the dialog. We catch defensively to keep the rejection from
        // becoming an unhandled promise from this no-await call site.
        modelStore.checkSpaceAndDownload(picked.id).catch(() => {
          // intentionally swallowed — downloadError already drives the UI.
        });
      }
    } finally {
      finishingRef.current = false;
      setIsFinishing(false);
    }
  }, []);

  return {l10n, next, goBack, skip, finish, selectTopic, isFinishing};
};
