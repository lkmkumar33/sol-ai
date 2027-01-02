import {
  hasVideoCapability,
  hasMultimodalCapability,
  hasRealtimeCapability,
  hasAudioCapability,
  hasWebCapability,
  hasCodeCapability,
  hasMemoryCapability,
  hasToolsCapability,
  getActiveCapabilities,
  hasAnyCapabilities,
  createCapabilitiesFromLegacyType,
} from '../studio-capabilities';
import type {Studio} from '../../types/studio';

describe('studio-capabilities', () => {
  const createMockStudio = (capabilities = {}): Studio => ({
    type: 'local',
    id: 'test-studio',
    name: 'Test Studio',
    systemPrompt: 'Test prompt',
    isSystemPromptChanged: false,
    useAIPrompt: false,
    parameters: {},
    parameterSchema: [],
    capabilities,
    source: 'local',
  });

  describe('capability check functions', () => {
    it('should detect video capability', () => {
      const studioWithVideo = createMockStudio({video: true});
      const studioWithoutVideo = createMockStudio({video: false});
      const studioNoCapabilities = createMockStudio();

      expect(hasVideoCapability(studioWithVideo)).toBe(true);
      expect(hasVideoCapability(studioWithoutVideo)).toBe(false);
      expect(hasVideoCapability(studioNoCapabilities)).toBe(false);
    });

    it('should detect multimodal capability', () => {
      const studioWithMultimodal = createMockStudio({multimodal: true});
      const studioWithoutMultimodal = createMockStudio({multimodal: false});

      expect(hasMultimodalCapability(studioWithMultimodal)).toBe(true);
      expect(hasMultimodalCapability(studioWithoutMultimodal)).toBe(false);
    });

    it('should detect realtime capability', () => {
      const studioWithRealtime = createMockStudio({realtime: true});
      const studioWithoutRealtime = createMockStudio({realtime: false});

      expect(hasRealtimeCapability(studioWithRealtime)).toBe(true);
      expect(hasRealtimeCapability(studioWithoutRealtime)).toBe(false);
    });

    it('should detect audio capability', () => {
      const studioWithAudio = createMockStudio({audio: true});
      const studioWithoutAudio = createMockStudio({audio: false});

      expect(hasAudioCapability(studioWithAudio)).toBe(true);
      expect(hasAudioCapability(studioWithoutAudio)).toBe(false);
    });

    it('should detect web capability', () => {
      const studioWithWeb = createMockStudio({web: true});
      const studioWithoutWeb = createMockStudio({web: false});

      expect(hasWebCapability(studioWithWeb)).toBe(true);
      expect(hasWebCapability(studioWithoutWeb)).toBe(false);
    });

    it('should detect code capability', () => {
      const studioWithCode = createMockStudio({code: true});
      const studioWithoutCode = createMockStudio({code: false});

      expect(hasCodeCapability(studioWithCode)).toBe(true);
      expect(hasCodeCapability(studioWithoutCode)).toBe(false);
    });

    it('should detect memory capability', () => {
      const studioWithMemory = createMockStudio({memory: true});
      const studioWithoutMemory = createMockStudio({memory: false});

      expect(hasMemoryCapability(studioWithMemory)).toBe(true);
      expect(hasMemoryCapability(studioWithoutMemory)).toBe(false);
    });

    it('should detect tools capability', () => {
      const studioWithTools = createMockStudio({tools: true});
      const studioWithoutTools = createMockStudio({tools: false});

      expect(hasToolsCapability(studioWithTools)).toBe(true);
      expect(hasToolsCapability(studioWithoutTools)).toBe(false);
    });
  });

  describe('getActiveCapabilities', () => {
    it('should return all active capabilities', () => {
      const studio = createMockStudio({
        video: true,
        multimodal: true,
        code: true,
        web: false,
      });

      const active = getActiveCapabilities(studio);

      expect(active).toContain('video');
      expect(active).toContain('multimodal');
      expect(active).toContain('code');
      expect(active).not.toContain('web');
      expect(active.length).toBe(3);
    });

    it('should return empty array when no capabilities', () => {
      const studio = createMockStudio();

      expect(getActiveCapabilities(studio)).toEqual([]);
    });

    it('should return empty array when all capabilities are false', () => {
      const studio = createMockStudio({
        video: false,
        multimodal: false,
        code: false,
      });

      expect(getActiveCapabilities(studio)).toEqual([]);
    });
  });

  describe('hasAnyCapabilities', () => {
    it('should return true when studio has at least one capability', () => {
      const studio = createMockStudio({video: true});

      expect(hasAnyCapabilities(studio)).toBe(true);
    });

    it('should return false when studio has no capabilities', () => {
      const studio = createMockStudio();

      expect(hasAnyCapabilities(studio)).toBe(false);
    });

    it('should return false when all capabilities are false', () => {
      const studio = createMockStudio({
        video: false,
        multimodal: false,
      });

      expect(hasAnyCapabilities(studio)).toBe(false);
    });
  });

  describe('createCapabilitiesFromLegacyType', () => {
    it('should create video capabilities for video type', () => {
      const capabilities = createCapabilitiesFromLegacyType('video');

      expect(capabilities).toEqual({
        video: true,
        multimodal: true,
      });
    });

    it('should create empty capabilities for assistant type', () => {
      const capabilities = createCapabilitiesFromLegacyType('assistant');

      expect(capabilities).toEqual({});
    });

    it('should create empty capabilities for roleplay type', () => {
      const capabilities = createCapabilitiesFromLegacyType('roleplay');

      expect(capabilities).toEqual({});
    });
  });
});
