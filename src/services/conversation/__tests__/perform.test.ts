import {toExpressive} from '../expression';
import {buildGuidance} from '../guidance';
import {detectPerformance} from '../perform';

describe('detectPerformance', () => {
  it.each([
    ['giggle', 'giggle'],
    ['do giggle', 'giggle'],
    ['Can you giggle for me?', 'giggle'],
    ['please laugh', 'laugh'],
    ['giggle karo', 'giggle'],
    ['thoda hanso', 'laugh'],
    ['smile', 'smile'],
    ['cry for me', 'cry'],
    ['give me a big sigh', 'sigh'],
    ['talk in an angry voice', 'angry'],
    ['say something sweetly', 'caring'],
    ['be excited', 'excited'],
    ['whisper', 'whisper'],
    ['can you please laugh', 'laugh'],
    ['laugh again', 'laugh'],
    ['giggle like a girl', 'giggle'],
    ['ek baar hanso', 'laugh'],
    ['can you laugh 😄', 'laugh'],
    ['say it in a sad voice', 'sad'],
  ])('acts out "%s"', (text, act) => {
    expect(detectPerformance(text)?.act).toBe(act);
  });

  it.each([
    'why do people giggle?',
    'how does a laugh work',
    'i want to cry',
    'i am sad',
    'sad',
    'my boss will be angry tomorrow',
    'Can you talk about how to stay happy at work?',
    'Can you say what causes a sad mood and how to treat it?',
    'Please answer in detail: how do I deal with angry customers?',
  ])('answers "%s" normally', text => {
    expect(detectPerformance(text)).toBeNull();
  });

  it('tells the model to do it, typed or spoken', () => {
    for (const spoken of [true, false]) {
      expect(buildGuidance('do giggle', [], spoken)).toContain(
        'Do not explain, define or teach it',
      );
    }
  });

  it('turns a performed sigh into a sound, never a word', () => {
    expect(toExpressive('Haah... okay.', true)).toBe('<sigh> okay.');
    expect(toExpressive('Haah... okay.', false).trim()).toBe('okay.');
  });

  it.each([
    '*giggles playfully*',
    '*laughs out loud*',
    '*giggles and blushes*',
    '*chuckles nervously*',
    '*cries*',
    '*sniffles*',
    '*sobbing softly*',
    '*blushes*',
  ])('never reads "%s" aloud', cue => {
    expect(toExpressive(`${cue} Hello.`, false).trim()).toBe('Hello.');
  });

  it('keeps emphasis, and says a requested laugh on plain voices', () => {
    expect(toExpressive('That is *very* **good**.', false)).toBe(
      'That is *very* **good**.',
    );
    expect(toExpressive('Hehehe! Got me.', false, true, true)).toBe(
      'Hehehe! Got me.',
    );
  });
});
