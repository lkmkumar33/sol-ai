import {
  createNewAssistantStudio,
  createNewRoleplayStudio,
  createNewVideoStudio,
  prepareStudioForEditing,
} from '../studio-templates';
import {
  ASSISTANT_SCHEMA,
  ROLEPLAY_SCHEMA,
  VIDEO_SCHEMA,
} from '../../types/studio';
import type {Studio} from '../../types/studio';

describe('Studio Templates', () => {
  describe('createNewAssistantStudio', () => {
    it('should create a new assistant studio with correct defaults', () => {
      const studio = createNewAssistantStudio();

      expect(studio).toEqual({
        type: 'local',
        name: '',
        description: '',
        systemPrompt: '',
        originalSystemPrompt: '',
        isSystemPromptChanged: false,
        useAIPrompt: false,
        parameters: {},
        parameterSchema: ASSISTANT_SCHEMA,
        source: 'local',
        capabilities: {},
      });
    });

    it('should not have an id (for new studio creation)', () => {
      const studio = createNewAssistantStudio();
      expect(studio.id).toBeUndefined();
    });
  });

  describe('createNewRoleplayStudio', () => {
    it('should create a new roleplay studio with correct defaults', () => {
      const studio = createNewRoleplayStudio();

      expect(studio.type).toBe('local');
      expect(studio.name).toBe('');
      expect(studio.parameterSchema).toEqual(ROLEPLAY_SCHEMA);
      expect(studio.parameters).toEqual({
        world: '',
        location: '',
        aiRole: '',
        userRole: '',
        situation: '',
        toneStyle: '',
      });
      expect(studio.systemPrompt).toContain('{{world}}'); // Should contain template
    });
  });

  describe('createNewVideoStudio', () => {
    it('should create a new video studio with correct defaults', () => {
      const studio = createNewVideoStudio();

      expect(studio.type).toBe('local');
      expect(studio.name).toBe('');
      expect(studio.systemPrompt).toBe(
        'You are Lookie, an AI assistant giving real-time, concise descriptions of a video feed. Use few words. If unsure, say so clearly.',
      );
      expect(studio.originalSystemPrompt).toBe(
        'You are Lookie, an AI assistant giving real-time, concise descriptions of a video feed. Use few words. If unsure, say so clearly.',
      );
      expect(studio.parameterSchema).toEqual(VIDEO_SCHEMA);
      expect(studio.parameters).toEqual({
        captureInterval: '3000',
      });
      expect(studio.capabilities?.video).toBe(true);
    });
  });

  describe('prepareStudioForEditing', () => {
    it('should prepare a studio for editing with all required fields', () => {
      const existingStudio: Studio = {
        type: 'local',
        id: 'test-id',
        name: 'Test Studio',
        systemPrompt: 'Test prompt',
        isSystemPromptChanged: false,
        useAIPrompt: false,
        parameters: {test: 'value'},
        parameterSchema: [],
        source: 'local',
        capabilities: {},
      };

      const prepared = prepareStudioForEditing(existingStudio);

      expect(prepared.id).toBe('test-id');
      expect(prepared.name).toBe('Test Studio');
      expect(prepared.description).toBe(''); // Should default to empty string
      expect(prepared.originalSystemPrompt).toBe('Test prompt'); // Should default to systemPrompt
    });
  });
});
