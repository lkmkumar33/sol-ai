import {useEffect, useState} from 'react';

import {chatSessionStore, modelStore} from '../store';
import {talentRegistry} from '../services/talents';
import {Studio} from '../types/studio';

interface UseStudioLoadHintOptions {
  activeStudio: Studio | undefined;
  // Only evaluate while the chat surface is mounted and visible, so the hint
  // never fires over drawers / settings. The suppressor is set only after the
  // predicate ran, so a re-focus with the same signature can re-fire.
  isFocused: boolean;
}

interface UseStudioLoadHintReturn {
  // Set when a heavy-talent studio loads below its recommended context. Cleared
  // by the host on dismiss or when superseded by the reload snackbar.
  hintVisible: boolean;
  dismiss: () => void;
}

// One-shot snackbar trigger when a studio with a heavy talent loads into a chat
// whose runtime n_ctx is below the talent's recommendation. Declarative only —
// reads recommendedContextTokens, never moves a banner trigger.
export const useStudioLoadHint = ({
  activeStudio,
  isFocused,
}: UseStudioLoadHintOptions): UseStudioLoadHintReturn => {
  const [hintVisible, setHintVisible] = useState(false);

  const nCtx = modelStore.activeContextSettings?.n_ctx;
  const studioId = activeStudio?.id;
  const talentNames = (activeStudio?.pact?.talents ?? [])
    .map(ref => ref.name)
    .sort()
    .join(',');

  useEffect(() => {
    if (!isFocused || !studioId || nCtx === undefined) {
      return;
    }

    const recommendation = (activeStudio?.pact?.talents ?? []).reduce(
      (max, ref) => {
        const rec = talentRegistry.get(ref.name)?.recommendedContextTokens;
        return rec != null && rec > max ? rec : max;
      },
      0,
    );

    if (recommendation <= nCtx) {
      return;
    }

    const signature = `${studioId}|${nCtx}|${talentNames}`;
    if (chatSessionStore.studioLoadHintSeen.has(signature)) {
      return;
    }

    chatSessionStore.markStudioLoadHintSeen(signature);
    setHintVisible(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused, studioId, nCtx, talentNames]);

  return {
    hintVisible,
    dismiss: () => setHintVisible(false),
  };
};
