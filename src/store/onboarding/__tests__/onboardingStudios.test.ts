import {
  ONBOARDING_STUDIOS,
  TOPIC_TO_STUDIO,
  entryId,
  resolveStudioForTopic,
} from '../onboardingStudios';
import {TOPIC_KEYS} from '../types';

const ID_PATTERN = /^[^/]+\/[^/]+\/[^/]+\.gguf$/;

const allEntries = ONBOARDING_STUDIOS.flatMap(p =>
  p.models.map(m => [p.key, m.tier, m] as const),
);

describe('onboardingStudios', () => {
  it('exposes five studios (pip/codie/sage/echo/muse)', () => {
    expect(ONBOARDING_STUDIOS.map(p => p.key)).toEqual([
      'pip',
      'codie',
      'sage',
      'echo',
      'muse',
    ]);
  });

  it('maps every topic key to a studio; else falls back to pip', () => {
    for (const key of TOPIC_KEYS) {
      expect(TOPIC_TO_STUDIO[key]).toBeDefined();
    }
    expect(TOPIC_TO_STUDIO.else.key).toBe('pip');
    expect(TOPIC_TO_STUDIO.smartchat.key).toBe('pip');
  });

  it('resolveStudioForTopic handles null (treated as else → pip)', () => {
    expect(resolveStudioForTopic(null).key).toBe('pip');
  });

  it.each(ONBOARDING_STUDIOS.map(p => [p.key, p] as const))(
    'studio %s has 3 tiers in quick/balanced/best order with exactly one recommended (balanced)',
    (_key, studio) => {
      expect(studio.models).toHaveLength(3);
      expect(studio.models.map(m => m.tier)).toEqual([
        'quick',
        'balanced',
        'best',
      ]);
      const recommended = studio.models.filter(m => m.recommended);
      expect(recommended).toHaveLength(1);
      expect(recommended[0].tier).toBe('balanced');
    },
  );

  it.each(allEntries)(
    '%s/%s entry has non-empty repo/filename and id matches the canonical shape',
    (_studioKey, _tier, entry) => {
      expect(entry.repo.length).toBeGreaterThan(0);
      expect(entry.filename.length).toBeGreaterThan(0);
      expect(entryId(entry)).toMatch(ID_PATTERN);
    },
  );

  it.each(allEntries)(
    '%s/%s entry downloadUrl equals huggingface.co/<repo>/resolve/main/<filename>',
    (_studioKey, _tier, entry) => {
      expect(entry.downloadUrl).toBe(
        `https://huggingface.co/${entry.repo}/resolve/main/${entry.filename}`,
      );
    },
  );

  it.each(allEntries)(
    '%s/%s entry has populated picker fields (sizeBytes, params, displayName, author)',
    (_studioKey, _tier, entry) => {
      expect(entry.sizeBytes).toBeGreaterThan(0);
      expect(entry.params).toBeGreaterThan(0);
      expect(entry.displayName.length).toBeGreaterThan(0);
      expect(entry.author.length).toBeGreaterThan(0);
    },
  );
});
