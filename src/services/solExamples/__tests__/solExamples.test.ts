import {buildSolExampleBlock, findSolExamples} from '..';

describe('SOL examples', () => {
  it('finds chats on the same topic', () => {
    const found = findSolExamples('I have a job interview tomorrow');
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThanOrEqual(2);
    expect(found[0]!.join(' ').toLowerCase()).toContain('interview');
  });

  it('keeps the script the user writes in', () => {
    const found = findSolExamples('मुझे रात को नींद नहीं आती');
    expect(found.length).toBeGreaterThan(0);
    found.forEach(chat => expect(chat[0]).toMatch(/[\u0900-\u097f]/));
  });

  it('adds nothing when there is no useful match', () => {
    expect(buildSolExampleBlock('')).toBe('');
    expect(buildSolExampleBlock('qzxv blorptak')).toBe('');
  });
});
