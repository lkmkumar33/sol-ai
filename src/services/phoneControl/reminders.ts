/** "remind me ..." in English and Hinglish, set in the phone's clock app. */
import type {Action} from './types';

const AM = /^(am|a\.m\.?|subah|सुबह)$/iu;

const at = (
  hourText: string,
  minuteText: string | undefined,
  half: string | undefined,
  label: string,
): Action => {
  let hour = Number(hourText);
  const minute = Number(minuteText ?? 0);
  if (hour > 23 || minute > 59) {
    return {action: 'ask', question: 'That time is not valid. Say it again.'};
  }
  if (half && hour <= 12) {
    hour = (hour % 12) + (AM.test(half) ? 0 : 12);
  } else if (hour >= 1 && hour <= 12) {
    return {
      action: 'ask',
      question: `${hourText} AM or PM? Say the reminder again with it.`,
    };
  }
  return {action: 'alarm', hour, minute, label: label || 'Reminder'};
};

const TIME = String.raw`(\d{1,2})(?::(\d{2}))? ?(am|pm|a\.m\.?|p\.m\.?)?`;
const START = String.raw`^(?:remind me|set (?:a |an )?(?:reminder|alarm))`;
const timeFirst = new RegExp(
  `${START} (?:at|for) ${TIME}(?: (?:to|for|that) (.+))?$`,
  'iu',
);
const timeLast = new RegExp(`${START} (?:to|for) (.+) at ${TIME}$`, 'iu');
const hinglish =
  /^(subah|shaam|sham|raat|dopahar)? ?(\d{1,2})(?::(\d{2}))? baje (?:mujhe )?(?:yaad (?:dilana|dila dena|karana)|alarm lagao)(?: ki)? ?(.*)$/iu;
const inMinutes =
  /^(?:remind me|set (?:a )?timer)(?: in| for)? (\d{1,4}) ?(seconds?|minutes?|mins?|hours?)(?: (?:to|for) (.+))?$/iu;

export const parseReminder = (text: string): Action | null => {
  const soon = inMinutes.exec(text);
  if (soon) {
    const unit = soon[2].toLowerCase();
    const size = unit.startsWith('h') ? 3600 : unit.startsWith('s') ? 1 : 60;
    const seconds = Number(soon[1]) * size;
    return seconds >= 1 && seconds <= 86400
      ? {action: 'timer', seconds, label: soon[3] || 'Reminder'}
      : {action: 'ask', question: 'A timer can be at most 24 hours.'};
  }
  const first = timeFirst.exec(text);
  if (first) {
    return at(first[1], first[2], first[3], first[4]);
  }
  const last = timeLast.exec(text);
  if (last) {
    return at(last[2], last[3], last[4], last[1]);
  }
  const local = hinglish.exec(text);
  if (local) {
    return at(local[2], local[3], local[1], local[4]);
  }
  return null;
};
