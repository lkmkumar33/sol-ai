import {analyze, buildVoiceGuidance, toSpokenText} from '..';

it('reads language and mood cautiously', () => {
  expect(analyze('Sol, aaj mera interview tha').language).toBe('hinglish');
  expect(analyze('I failed my interview').mood).toBe('sad');
  expect(analyze('What is DNS?').mood).toBe('neutral');
  expect(analyze("I'm fine", ['I failed my interview']).confidence).toBe(0.5);
});

it('adds guidance only for what it saw', () => {
  expect(buildVoiceGuidance('What is DNS?')).not.toContain('may be feeling');
  expect(buildVoiceGuidance('no, I meant DHCP')).toContain('correcting');
});

it('cleans speech but keeps numbers', () => {
  expect(toSpokenText('**Pay 500** at https://example.com/a. 😀')).toBe(
    'Pay 500 at a link to example.com.',
  );
  expect(toSpokenText('Plain sentence 2 + 2.')).toBe('Plain sentence 2 + 2.');
});
