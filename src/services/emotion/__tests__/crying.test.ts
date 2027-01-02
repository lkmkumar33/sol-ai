import {analyzeEmotion, isHeavy} from '../engine';
import {deliveryFor} from '../response';

describe('feeling low and crying', () => {
  it('reads feeling down as sadness', () => {
    expect(
      analyzeEmotion('Feeling pretty down today.').primaryEmotion?.emotion,
    ).toBe('sadness');
  });

  it('gives crying a softer voice than sadness', () => {
    const crying = analyzeEmotion(
      "I haven't stopped crying since this morning.",
    );
    expect(crying.primaryEmotion?.emotion).toBe('weeping');
    expect(isHeavy(crying)).toBe(true);
    expect(deliveryFor(crying).speed).toBeLessThan(
      deliveryFor(analyzeEmotion('I am sad')).speed,
    );
  });

  it('does not treat a download or a crying baby as distress', () => {
    for (const text of ['How do I download a file?', 'The baby was crying']) {
      expect(analyzeEmotion(text).primaryEmotion).toBeNull();
    }
  });
});
