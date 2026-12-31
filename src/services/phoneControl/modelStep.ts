/** Asks whichever model is active in Sol, on the phone or cloud, for a step. */
import {toJS} from 'mobx';

import {modelStore} from '../../store';
import type {ApiCompletionParams} from '../../utils/completionTypes';
import type {Complete} from './agent';

export const completeWithActiveModel: Complete = async (system, user) => {
  const lease = await modelStore.acquireGeneration();
  if (!lease) {
    throw new Error('No model is loaded. Pick one in AI Model first.');
  }
  const stop = () => {
    lease.engine.stopCompletion();
  };
  lease.signal.addEventListener('abort', stop, {once: true});
  try {
    const result = await lease.engine.completion({
      messages: [
        {role: 'system', content: system},
        {role: 'user', content: user},
      ],
      temperature: 0.1,
      n_predict: 300,
      stop: toJS(modelStore.activeModel?.stopWords),
      reasoning: {enabled: false},
      enable_thinking: false,
      jinja: true,
    } as ApiCompletionParams);
    return result.content || result.text;
  } finally {
    lease.signal.removeEventListener('abort', stop);
    lease.end();
  }
};
