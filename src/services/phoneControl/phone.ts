/** Calls and messages. These need no model, so they are quick. */
import {findContact, Match} from './contacts';
import type {Action, MessageApp, PhoneBridge, Screen} from './types';

export interface Outcome {
  note: string;
  ok: boolean;
  /** Ends the task: the user refused, or has to decide something. */
  halt?: boolean;
}

export type PhoneAction = Extract<
  Action,
  {action: 'call' | 'answer_call' | 'end_call' | 'message'}
>;

const stop = (note: string): Outcome => ({ok: false, halt: true, note});

const norm = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

const lookUp = async (
  bridge: PhoneBridge,
  name: string,
): Promise<Match | Outcome> => {
  const found = findContact(await bridge.listContacts(), name);
  if (!Array.isArray(found)) {
    return found;
  }
  return stop(
    found.length
      ? `More than one contact matches "${name}": ${found.join(', ')}. Say the full name.`
      : `No contact found for "${name}".`,
  );
};

/** The send button, but only if our text is really in the message box. */
export const findSendButton = (screen: Screen, text: string) => {
  const start = norm(text).slice(0, 60);
  const typed = screen.items.some(
    i => i.editable && norm(i.label).startsWith(start),
  );
  if (!typed) {
    return undefined;
  }
  return screen.items.find(
    i =>
      i.clickable &&
      !i.editable &&
      (/(^|_)send/i.test(i.viewId) ||
        /^(send|भेजें)( sms| message)?$/i.test(i.label)),
  );
};

const send = async (
  bridge: PhoneBridge,
  app: MessageApp,
  number: string,
  text: string,
): Promise<Outcome> => {
  const target = await bridge.openMessage(app, number, text);
  if (!target) {
    return stop(`I could not open ${app === 'sms' ? 'Messages' : 'WhatsApp'}.`);
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    await bridge.settle(1000);
    if (await bridge.isStopped()) {
      return stop('stopped');
    }
    const screen = await bridge.readScreen();
    if (screen.packageName !== target) {
      continue;
    }
    const button = findSendButton(screen, text);
    if (button && (await bridge.tap(screen.id, button.index))) {
      return {ok: true, note: 'message sent'};
    }
  }
  return stop(
    'The message is ready, but I could not press Send. Please check it.',
  );
};

/**
 * `trusted` means the user's own words asked for this and they turned off the
 * extra question. Anything a model decides on is always confirmed.
 */
const DISTANCE = /\d+(?:[.,]\d+)?\s?(?:km|mi|m)\b|\d+\s?(?:किमी|कि\.मी|मीटर)/i;

/** Reads the distance Google Maps shows. It is never worked out or guessed here. */
export const showDistance = async (
  bridge: PhoneBridge,
  place: string,
): Promise<Outcome> => {
  if (!(await bridge.openDirections(place))) {
    return stop('I could not open Google Maps.');
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    await bridge.settle(1000);
    if (await bridge.isStopped()) {
      return stop('stopped');
    }
    const screen = await bridge.readScreen();
    if (screen.packageName !== 'com.google.android.apps.maps') {
      continue;
    }
    const shown = screen.items.find(i => DISTANCE.test(i.label));
    if (shown) {
      return {
        ok: true,
        halt: true,
        note: `Maps shows for ${place}: ${shown.label}`,
      };
    }
  }
  return stop(`Maps is open for ${place}. Please read the distance there.`);
};

export const performPhone = async (
  bridge: PhoneBridge,
  action: PhoneAction,
  fromUser: boolean,
  trusted: boolean,
): Promise<Outcome> => {
  if (action.action === 'end_call') {
    const ended = await bridge.endCall();
    return {ok: ended, note: ended ? 'call ended' : 'I could not end a call.'};
  }
  if (action.action === 'answer_call') {
    // Answering opens the microphone to the caller, so a model must ask.
    if (!fromUser && !(await bridge.confirm('Answer the incoming call?'))) {
      return stop('Cancelled. The call was not answered.');
    }
    const answered = await bridge.answerCall();
    return {
      ok: answered,
      halt: true,
      note: answered ? 'call answered' : 'I could not answer the call.',
    };
  }
  const match = await lookUp(bridge, action.name);
  if (!('contact' in match)) {
    return match;
  }
  const {name, number} = match.contact;
  const who = `${name} (${number})`;
  // A call you asked for by exact name goes straight through. Messages are
  // shown first, because speech recognition can get the words wrong.
  const direct =
    fromUser && match.sure && (action.action === 'call' || trusted);
  if (!direct) {
    const question =
      action.action === 'call'
        ? `Call ${who}?`
        : `Send by ${action.app === 'sms' ? 'SMS' : 'WhatsApp'} to ${who}:\n"${action.text}"`;
    if (!(await bridge.confirm(question))) {
      return stop('Cancelled. Nothing was sent or dialled.');
    }
  }
  if (await bridge.isStopped()) {
    return stop('stopped');
  }
  if (action.action === 'message') {
    return send(bridge, action.app, number, action.text);
  }
  const dialled = await bridge.call(number);
  return dialled
    ? {ok: true, halt: true, note: `calling ${name}`}
    : stop('I could not place the call. Check the call permission.');
};
