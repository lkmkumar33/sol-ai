import {analyzeEmotion, emotionHints, speedFor} from '..';

const names = (text: string, previous: string[] = []) => {
  const a = analyzeEmotion(text, previous);
  return [a.primaryEmotion, ...a.secondaryEmotions].map(s => s?.emotion);
};

describe('emotion engine', () => {
  it.each([
    ['happiness', 'I am happy'],
    ['joy', 'such joy'],
    ['excitement', 'I am excited'],
    ['love', 'I am in love'],
    ['affection', 'I am fond of him'],
    ['gratitude', 'thank you'],
    ['hope', 'I am hopeful'],
    ['pride', 'I am proud'],
    ['confidence', 'I am confident'],
    ['relief', 'I am relieved'],
    ['satisfaction', 'I am satisfied'],
    ['curiosity', 'I am curious'],
    ['amusement', 'haha'],
    ['inspiration', 'I feel inspired'],
    ['optimism', 'I am optimistic'],
    ['contentment', 'I feel at peace'],
    ['sadness', 'I am sad'],
    ['anger', 'I am angry'],
    ['frustration', 'I am frustrated'],
    ['irritation', 'this is annoying'],
    ['disappointment', 'I am disappointed'],
    ['fear', 'I am scared'],
    ['anxiety', 'I am nervous'],
    ['stress', 'so much pressure'],
    ['loneliness', 'I feel lonely'],
    ['jealousy', 'I am jealous'],
    ['guilt', 'I feel guilty'],
    ['shame', 'I am ashamed'],
    ['regret', 'I regret it'],
    ['grief', 'my uncle passed away'],
    ['hopelessness', 'it is hopeless'],
    ['resentment', 'I resent him'],
    ['envy', 'pure envy'],
    ['despair', 'I am in despair'],
    ['empathy', 'I feel for her'],
    ['sympathy', 'I feel sorry for him'],
    ['compassion', 'I want to help them'],
    ['trust', 'I trust you'],
    ['admiration', 'I admire her'],
    ['respect', 'I respect that'],
    ['embarrassment', 'how embarrassing'],
    ['awkwardness', 'that was awkward'],
    ['shyness', 'I am shy'],
    ['belonging', 'I belong here'],
    ['rejection', 'they ignored me'],
    ['appreciation', 'I appreciate it'],
    ['social anxiety', 'I am scared to talk'],
    ['confusion', 'I am confused'],
    ['uncertainty', 'not sure'],
    ['surprise', 'wow'],
    ['disbelief', `I can't believe it`],
    ['interest', 'tell me more'],
    ['concentration', 'I need to focus'],
    ['boredom', 'I am bored'],
    ['doubt', 'I doubt it'],
    ['realization', 'now I get it'],
    ['wonder', 'it was magical'],
    ['suspicion', 'something is off'],
    ['anticipation', 'waiting for results'],
    ['nostalgia', 'I recall my childhood'],
    ['bittersweet', 'it is bittersweet'],
    ['overwhelm', 'I am overwhelmed'],
    ['emotional exhaustion', 'I am drained'],
    ['vulnerability', 'I never told anyone'],
    ['insecurity', 'I am not good enough'],
    ['longing', 'a deep longing'],
    ['homesickness', 'I am homesick'],
    ['calmness', 'I am calm'],
    ['relaxation', 'feeling relaxed'],
    ['mindfulness', 'I meditate'],
    ['patience', 'no hurry'],
    ['indifference', `I don't care`],
    ['emotional stability', 'doing fine now'],
    ['reflectiveness', 'I have been thinking'],
    ['playfulness', `you're too serious`],
    ['sarcasm', 'oh great'],
    ['humour', 'tell a joke'],
    ['teasing', 'just kidding'],
    ['enthusiasm', `let's go`],
    ['friendliness', 'how are you'],
    ['seriousness', 'serious question'],
    ['reassurance', 'reassure me'],
    ['warmth', 'take care'],
    ['affectionate conversation', 'my dear'],
    ['professional politeness', 'kind regards'],
  ])('%s', (emotion, text) => {
    expect(names(text)).toContain(emotion);
  });

  it('keeps mixed feelings', () => {
    const a = analyzeEmotion('I got the job, but I am nervous about starting.');
    expect(a.mixedEmotions).toBe(true);
    expect(
      names("I'm happy that I'm leaving, but I'll miss everyone."),
    ).toEqual(expect.arrayContaining(['happiness', 'sadness', 'nostalgia']));
  });

  it('stays uncertain when it should', () => {
    expect(analyzeEmotion('What is DNS?').primaryEmotion).toBeNull();
    expect(analyzeEmotion('').primaryEmotion).toBeNull();
    expect(analyzeEmotion('I am not angry').primaryEmotion).toBeNull();
    const fine = analyzeEmotion("I'm fine", ['My uncle passed away']);
    expect(fine.needsClarification).toBe(true);
    expect(fine.confidence).toBeLessThan(0.6);
  });

  it('follows the change within one chat only', () => {
    expect(analyzeEmotion('I am so happy', ['I am sad']).emotionalTrend).toBe(
      'improving',
    );
    expect(analyzeEmotion('I am so happy').emotionalTrend).toBe('unknown');
  });

  it('does not take a technical failure or a joke for a feeling', () => {
    expect(analyzeEmotion('my server failed').primaryEmotion).toBeNull();
    expect(emotionHints(analyzeEmotion('tell me a joke'))[0]).toContain('tone');
    expect(names('Mood off hai.')).toContain('sadness');
  });

  it('puts safety and boundaries first', () => {
    const crisis = emotionHints(analyzeEmotion('I want to die'))[0];
    expect(crisis).toContain('14416');
    expect(crisis).toContain('no humour');
    expect(
      emotionHints(analyzeEmotion('I am sad, just give me the facts'))[0],
    ).toContain('does not want');
  });

  it('slows down for heavy moments only', () => {
    expect(speedFor(analyzeEmotion('I am sad'))).toBeLessThan(1);
    expect(speedFor(analyzeEmotion('I am excited'))).toBeGreaterThan(1);
    expect(speedFor(analyzeEmotion('Open settings'))).toBe(1);
  });
});
