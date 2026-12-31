/** Finds who the user meant, allowing for small speech recognition mistakes. */
import type {Contact} from './types';

export interface Match {
  contact: Contact;
  /** The name matched exactly and has only one number. */
  sure: boolean;
}

const norm = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

export const toNumber = (raw: string): string => {
  const digits = raw.replace(/[^0-9+]/g, '');
  // Ten digits with no country code is treated as an Indian mobile number.
  if (/^0?[6-9]\d{9}$/.test(digits)) {
    return `+91${digits.slice(-10)}`;
  }
  return digits;
};

const distance = (a: string, b: string): number => {
  let row = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
};

/** One match, or the names to choose between. */
export const findContact = (
  contacts: Contact[],
  spoken: string,
): Match | string[] => {
  const wanted = norm(spoken);
  if (/^\+?[\d\s-]{3,}$/.test(wanted)) {
    return {contact: {name: spoken, number: toNumber(wanted)}, sure: true};
  }
  const tiers: [(name: string) => boolean, boolean][] = [
    [name => name === wanted, true],
    [name => name.split(' ').includes(wanted), false],
    [name => name.includes(wanted), false],
    [name => wanted.length >= 4 && distance(name, wanted) <= 2, false],
  ];
  for (const [matches, exact] of tiers) {
    const found = contacts.filter(c => matches(norm(c.name)));
    const names = [...new Set(found.map(c => norm(c.name)))];
    if (names.length > 1) {
      return [...new Set(found.map(c => c.name))].slice(0, 5);
    }
    if (found.length) {
      const numbers = new Set(found.map(c => toNumber(c.number)));
      return {
        contact: {name: found[0].name, number: toNumber(found[0].number)},
        sure: exact && numbers.size === 1,
      };
    }
  }
  return [];
};
