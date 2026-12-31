/** Simple one-step commands in English, Hinglish and Hindi. No model needed. */
import {parseReminder} from './reminders';
import type {Action} from './types';

const clean = (text: string) =>
  text
    .trim()
    .replace(/[.!?।]+$/u, '')
    .replace(/\s+/g, ' ');

// A second instruction in the same sentence needs the model.
const COMPOUND = /(\s(and|then|aur|phir|fir)\s|\sऔर\s|\sफिर\s|,)/iu;

const END_CALL =
  /^((end|cut|disconnect|reject|decline)( the)? call|hang ?up|disconnect|(call|phone) (kaat|kat|cut|band)( do| karo| de)?|(कॉल|फोन|फ़ोन) (काटो|काट दो|बंद करो))$/iu;

const ANSWER_CALL =
  /^((answer|attend|accept|pick up|receive)( the)? call|pick up|(call|phone) (uthao|utha lo|utha do|receive karo)|(कॉल|फोन|फ़ोन) (उठाओ|उठा लो|उठा दो))$/iu;

const PLACE = [
  /^(?:open )?(?:google )?maps? (?:and )?search (?:for )?(.+?)(?:(?: location)? and (?:show |tell (?:me )?)?(?:the )?distance.*)?$/iu,
  /^search (.+?) (?:on|in) (?:google )?maps?$/iu,
  /^(?:distance to|how far is|directions to|navigate to) (.+?)(?: from (?:here|my (?:current )?location))?$/iu,
  /^(.+?) (?:kitna|kitni) (?:door|dur|duri|doori) (?:hai|he)$/iu,
  /^(.+?) (?:कितना|कितनी) (?:दूर|दूरी) है$/u,
];

const READ_MAIL =
  /^((read|check|show)( me)?( my)?( daily| new| unread)? (e-?mails?|mails?|gmail|inbox)|(mail|email|gmail) (check karo|padho|dikhao))$/iu;

const READ_CHAT = [
  /^(?:read|check|show)(?: me)?(?: my)?(?: unread| new| received)? (?:whatsapp(?: messages?| chats?)?|messages?)(?: from (?<from>.+))?$/iu,
  /^who (?:sent me (?:a )?messages?|messaged me)$/iu,
  /^(?:whatsapp|message|messages) (?:check karo|padho|dikhao|sunao)$/iu,
  /^(?<from>.+?) (?:ka|ke) (?:message|messages|msg) (?:padho|dikhao|sunao)$/iu,
];

const REPLY =
  /^reply (?:to )?(?<name>.+?)(?: saying | that |: ?)(?<text>.+)$/iu;

const MESSAGE = [
  /^(?:send (?:a )?)?(?<app>whatsapp|sms|text|message)(?: message)? (?:to )?(?<name>.+?)(?: saying | that |: ?)(?<text>.+)$/iu,
  /^(?<name>.+?) ko (?<app>whatsapp|sms|message|msg|reply)(?: message)?(?: bhejo| karo| kar do| bhej do)?(?: ki |: ?)(?<text>.+)$/iu,
  /^(?<name>.+?) को (?<app>व्हाट्सएप|व्हाट्सऐप|मैसेज|एसएमएस)(?: भेजो| करो| कर दो| भेज दो)? कि (?<text>.+)$/u,
];

const CALL = [
  /^(?:call|phone|dial) (.+)$/iu,
  /^(.+?) ko (?:call|phone)(?: (?:karo|lagao|kar do|laga do|milao))?$/iu,
  /^(.+?) को (?:कॉल|फोन|फ़ोन)(?: (?:करो|लगाओ|कर दो|लगा दो|मिलाओ))?$/u,
];

/** Calls and messages. The message body may contain "and", so it goes first. */
const parsePhone = (text: string): Action | null => {
  // Before calls: "remind me to call Ravi at 5 pm" must not dial now.
  const reminder = parseReminder(text);
  if (reminder) {
    return reminder;
  }
  if (READ_MAIL.test(text)) {
    return {action: 'read', app: 'gmail'};
  }
  for (const pattern of READ_CHAT) {
    const found = pattern.exec(text);
    if (found) {
      const from = found.groups?.from;
      return from
        ? {action: 'read', app: 'whatsapp', from}
        : {action: 'read', app: 'whatsapp'};
    }
  }
  const reply = REPLY.exec(text)?.groups;
  if (reply && !COMPOUND.test(reply.name)) {
    return {
      action: 'message',
      app: 'whatsapp',
      name: reply.name,
      text: reply.text,
    };
  }
  if (ANSWER_CALL.test(text)) {
    return {action: 'answer_call'};
  }
  if (END_CALL.test(text)) {
    return {action: 'end_call'};
  }
  for (const pattern of MESSAGE) {
    const found = pattern.exec(text)?.groups;
    if (found && !COMPOUND.test(found.name)) {
      return {
        action: 'message',
        app: /^(sms|text|एसएमएस)$/iu.test(found.app) ? 'sms' : 'whatsapp',
        name: found.name,
        text: found.text,
      };
    }
  }
  for (const pattern of PLACE) {
    const found = pattern.exec(text);
    if (found) {
      return {action: 'directions', place: found[1]};
    }
  }
  for (const pattern of CALL) {
    const found = pattern.exec(text);
    if (found && !COMPOUND.test(found[1])) {
      return {action: 'call', name: found[1]};
    }
  }
  return null;
};

const fixed: [RegExp, Action][] = [
  [
    /^(go )?back$|^(peeche|piche|wapas)( jao| chalo)?$|^(पीछे|वापस)( जाओ)?$/iu,
    {action: 'back'},
  ],
  [
    /^(go )?home$|^home( screen)?( par| pe)?( jao)?$|^होम( पर)?( जाओ)?$/iu,
    {action: 'home'},
  ],
  [
    /^scroll down$|^(neeche|niche)( scroll)?( karo)?$|^नीचे( स्क्रॉल)?( करो)?$/iu,
    {action: 'scroll', direction: 'down'},
  ],
  [
    /^scroll up$|^(upar|oopar)( scroll)?( karo)?$|^ऊपर( स्क्रॉल)?( करो)?$/iu,
    {action: 'scroll', direction: 'up'},
  ],
];

export const parseLocalCommand = (command: string): Action | null => {
  const text = clean(command);
  for (const [pattern, action] of fixed) {
    if (pattern.test(text)) {
      return action;
    }
  }
  const phone = parsePhone(text);
  if (phone) {
    return phone;
  }
  if (COMPOUND.test(text)) {
    return null;
  }
  const open =
    /^(?:open|launch) (.+)$/iu.exec(text) ??
    /^(.+?) (?:kholo|khol do|खोलो|खोल दो)$/iu.exec(text);
  if (open) {
    return {action: 'open_app', name: open[1]};
  }
  const tap =
    /^(?:tap|click|press)(?: on)? (.+)$/iu.exec(text) ??
    /^(.+?) (?:dabao|daba do|दबाओ|दबा दो)$/iu.exec(text);
  if (tap) {
    return {action: 'tap', label: tap[1]};
  }
  return null;
};
