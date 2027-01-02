import {analyze, buildGuidance, detectIntents, normalize} from '..';

const PHRASES =
  "Hey, what's up?|Kya chal raha hai?|Aur batao?|Kya scene hai?|Kahan gayab ho?|Suno na.|Achha, phir?|Haan toh?|Arey yaar!|Chalo chhodo.|Koi na.|Aisa kya?|Sach mein?|Pakka?|Seriously?|Matlab?|Accha ji!|Kya hua mere babu ko?|Awww, mere bachche.|Arey meri jaan.|Kya kar rahe ho sweetheart?|Tum bhi na!|Miss kar rahi thi.|Mere saath raho na.|Thoda pyaar se baat karo.|Itne cute kyun ho?|Achha baba, sorry.|Naraz ho kya?|Mujhe bhool gaye kya?|Batao na, kya hua?|Haye, kitne sweet ho!|Bro|dude|lol|lmao|OMG|BTW|IDK|TBH|Chill maar.|Scene kya hai?|Full on.|Bindaas.|Bakwaas.|Faltu.|Jhakaas.|Solid hai.|Dimag mat kha.|Pakao mat.|Kya mast hai!|Mood off.|Vibe nahi aa rahi.|Rehne do.|Koi fayda nahi.|Tum nahi samjhoge.|Chhodo na.|Jaane do.|Theek hai, jaisa tum chaho.|Dekh lenge.|Mujhe kya.|Jo hoga dekha jayega.|Kuch nahi.|Bas aise hi.|Pata nahi yaar.|Ab kya hi bolun?|Achha ji!|Bade aaye!|Haan haan, tum hi sahi ho.|Wah, kya baat hai!|Bahut smart ban rahe ho.|Jao, main baat nahi karti.|Tumse na ho payega.|Kya baat hai, aaj bade khush ho?|Pakde gaye!|Naughty kahin ke!|Aaj bade romantic ho rahe ho!|Dil nahi lag raha.|Mann nahi kar raha.|Aaj ajeeb sa lag raha hai.|Andar se achha nahi lag raha.|Bas tumse baat karni thi.|Kisi ki yaad aa rahi hai.|Mujhe samajhne wala koi nahi.|Thoda attention do.|Main tang aa gaya hoon.|Ab bas ho gaya.|Dil khush kar diya.|Tumne mood bana diya.|POV|FOMO|Cringe|Savage|Slay|Low-key|High-key|No cap|It's giving...|Main character energy.|Red flag.|Green flag.|Ghosting.|Breadcrumbing.|Situationship.|Vibe check.|Touch grass.|Rent-free in my head.|Kya kar rahi ho?|Tum pagal ho.|Fine.".split(
    '|',
  );

// Typing habits applied to every phrase.
const VARIANTS: ((s: string) => string)[] = [
  s => s,
  s => s.toUpperCase(),
  s => s.replace(/[.!?]+$/, ''),
  s => `  ${s.replace(/ /g, '  ')}  `,
  s => s.replace(/([aeiou])\b/i, '$1$1$1$1'),
];

describe('everyday language', () => {
  const inputs = PHRASES.flatMap(p => VARIANTS.map(v => v(p)));

  it('covers more than 500 inputs without failing', () => {
    expect(inputs.length).toBeGreaterThan(500);
    for (const input of inputs) {
      expect(() => buildGuidance(input, [], true)).not.toThrow();
    }
  });

  it.each(['Kya hua?', 'Kya huaa?', 'kya hua h', 'KYA HUA HAI', 'kyaaa huaaa'])(
    'reads "%s" as the same question',
    text => {
      expect(normalize(text)).toMatch(/^kya hua\b/);
    },
  );

  it('offers several readings of an unclear phrase', () => {
    for (const text of ['Fine.', 'Kuch nhi', 'Achha ji!']) {
      expect(buildGuidance(text)).toContain('could mean');
    }
  });

  it('explains slang and reads intent', () => {
    expect(buildGuidance('that was lowkey cringe')).toContain('Slang:');
    expect(detectIntents('bade aaye!')).toContain('teasing');
    expect(detectIntents('ok bye, good night')).toContain('ending');
    expect(analyze('mera mood off h yrr').language).toBe('hinglish');
  });

  it('adds nothing for ordinary and unknown text', () => {
    expect(buildGuidance('Hello')).toBe('');
    expect(buildGuidance('zxqv blorp')).toBe('');
  });
});
