/**
 * Phone commands spoken in voice mode. Anything that is not clearly a command
 * goes to the chat as before. Calls and messages wait for a spoken "yes".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {findApp, runTask} from './agent';
import {findContact} from './contacts';
import {parseLocalCommand} from './intents';
import type {Action, PhoneBridge} from './types';

const KEY = '@solai/phone-control/hands-free';
export const CONFIRM_MS = 30000;

export const isHandsFreeOn = async (): Promise<boolean> =>
  (await AsyncStorage.getItem(KEY)) === 'on';
export const setHandsFree = (on: boolean) =>
  AsyncStorage.setItem(KEY, on ? 'on' : 'off');

const YES =
  /^(yes|yes please|yeah|haan|haan ji|ji haan|send it|call now|kar do|bhej do|हाँ|हां|भेज दो|कर दो)$/iu;
const NO =
  /^(no|nope|cancel|stop|nahi|nahin|mat karo|rehne do|नहीं|मत करो|रहने दो)$/iu;

// Screen gestures make no sense while Sol itself is on screen.
const SPOKEN = new Set([
  'open_app',
  'call',
  'message',
  'answer_call',
  'end_call',
  'read',
  'alarm',
  'timer',
  'directions',
]);

const clean = (text: string) =>
  text
    .trim()
    .replace(/^(hey |ok )?sol[, ]+/i, '')
    .replace(/[.!?।,]+$/u, '')
    .trim();

type Outgoing = Extract<Action, {action: 'call' | 'message'}>;
let pending: {action: Outgoing; until: number} | null = null;
export const clearPending = () => {
  pending = null;
};

const run = (bridge: PhoneBridge, goal: string, confirmed = false) =>
  runTask(goal, {bridge, log: () => {}, trusted: confirmed});

/** Rebuilds the command with the contact's full name, so it cannot drift. */
const asCommand = (action: Outgoing) =>
  action.action === 'call'
    ? `call ${action.name}`
    : `send ${action.app} to ${action.name} saying ${action.text}`;

/**
 * Returns what Sol should say, or null when the words are not a phone command.
 */
export const handleSpokenCommand = async (
  heard: string,
  bridge: PhoneBridge,
  now = Date.now(),
): Promise<string | null> => {
  const text = clean(heard);
  const waiting = pending && now < pending.until ? pending.action : null;
  pending = null;
  if (waiting && YES.test(text)) {
    return run(bridge, asCommand(waiting), true);
  }
  if (waiting && NO.test(text)) {
    return 'Okay, cancelled.';
  }
  const action = parseLocalCommand(text);
  if (!action || !SPOKEN.has(action.action)) {
    return null;
  }
  // "open my heart to you" is conversation, not an app.
  if (
    action.action === 'open_app' &&
    !findApp(await bridge.listApps(), action.name)
  ) {
    return null;
  }
  if (action.action !== 'call' && action.action !== 'message') {
    return run(bridge, text);
  }
  const found = findContact(await bridge.listContacts(), action.name);
  if (Array.isArray(found)) {
    return found.length
      ? `I found ${found.join(', ')}. Say the command again with the full name.`
      : `I could not find ${action.name} in your contacts.`;
  }
  const {name} = found.contact;
  pending = {action: {...action, name}, until: now + CONFIRM_MS};
  // The question never says "yes", so Sol's own voice cannot confirm it.
  return action.action === 'call'
    ? `Should I call ${name}?`
    : `Should I send ${name} this message: ${action.text}`;
};
