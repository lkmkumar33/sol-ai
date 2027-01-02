import {chatSessionStore} from '../ChatSessionStore';
import {studioStore} from '../StudioStore';
import {defaultCompletionSettings} from '../ChatSessionStore';
import {CompletionParams} from '../../utils/completionTypes';
import type {Studio} from '../StudioStore';
import {bodyExtras} from '../../api/servers';

describe('ChatSessionStore - Studio Settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset store state
    chatSessionStore.sessions = [];
    chatSessionStore.activeSessionId = null;
    chatSessionStore.newChatStudioId = undefined;
    chatSessionStore.newChatCompletionSettings = {...defaultCompletionSettings};
    chatSessionStore.newChatThinkingOverride = undefined;
    // Reset studioStore
    studioStore.studios = [];
  });

  describe('resolveCompletionSettings', () => {
    it('should return system defaults when no other settings are available', async () => {
      const result = await chatSessionStore.resolveCompletionSettings();

      expect(result).toEqual(defaultCompletionSettings);
    });

    it('should apply global settings over system defaults', async () => {
      const globalSettings: Partial<CompletionParams> = {
        temperature: 0.8,
        top_p: 0.9,
      };

      chatSessionStore.newChatCompletionSettings = {
        ...defaultCompletionSettings,
        ...globalSettings,
      };

      const result = await chatSessionStore.resolveCompletionSettings();

      expect(result.temperature).toBe(0.8);
      expect(result.top_p).toBe(0.9);
    });

    it('should apply studio settings over global settings', async () => {
      const globalSettings: Partial<CompletionParams> = {
        temperature: 0.8,
        top_p: 0.9,
      };

      const studioSettings: Partial<CompletionParams> = {
        temperature: 0.5,
        top_k: 30,
      };

      chatSessionStore.newChatCompletionSettings = {
        ...defaultCompletionSettings,
        ...globalSettings,
      };

      // Set up a studio in the studioStore with completion settings
      const testStudio: Studio = {
        type: 'local',
        id: 'test-studio-id',
        name: 'Test Studio',
        description: 'Test studio for settings',
        systemPrompt: 'Test prompt',
        isSystemPromptChanged: false,
        useAIPrompt: false,
        parameters: {},
        parameterSchema: [],
        completionSettings: studioSettings as CompletionParams,
        source: 'local',
      };
      studioStore.studios.push(testStudio);

      const result = await chatSessionStore.resolveCompletionSettings(
        undefined,
        'test-studio-id',
      );

      expect(result.temperature).toBe(0.5); // From studio settings
      expect(result.top_p).toBe(0.9); // From global settings
      expect(result.top_k).toBe(30); // From studio settings
    });

    it('should apply session settings over all other settings', async () => {
      const globalSettings: Partial<CompletionParams> = {
        temperature: 0.8,
        top_p: 0.9,
      };

      const studioSettings: Partial<CompletionParams> = {
        temperature: 0.5,
        top_k: 30,
      };

      const sessionSettings: CompletionParams = {
        ...defaultCompletionSettings,
        temperature: 0.3,
        n_predict: 200,
      };

      chatSessionStore.newChatCompletionSettings = {
        ...defaultCompletionSettings,
        ...globalSettings,
      };

      chatSessionStore.sessions = [
        {
          id: 'test-session',
          title: 'Test Session',
          date: '2024-01-01',
          messages: [],
          completionSettings: sessionSettings,
          activeStudioId: 'test-studio-id',
          settingsSource: 'custom',
        },
      ];

      // Set up a studio in the studioStore with completion settings
      const testStudio: Studio = {
        type: 'local',
        id: 'test-studio-id',
        name: 'Test Studio',
        description: 'Test studio for settings',
        systemPrompt: 'Test prompt',
        isSystemPromptChanged: false,
        useAIPrompt: false,
        parameters: {},
        parameterSchema: [],
        completionSettings: studioSettings as CompletionParams,
        source: 'local',
      };
      studioStore.studios.push(testStudio);

      const result = await chatSessionStore.resolveCompletionSettings(
        'test-session',
        'test-studio-id',
      );

      expect(result.temperature).toBe(0.3); // From session settings
      expect(result.top_p).toBe(0.95); // From session settings (default value)
      expect(result.top_k).toBe(40); // From session settings (default value)
      expect(result.n_predict).toBe(200); // From session settings
    });
  });

  describe('getCurrentCompletionSettings', () => {
    it('should resolve settings for new chat with studio', async () => {
      const studioSettings: Partial<CompletionParams> = {
        temperature: 0.7,
      };

      chatSessionStore.newChatStudioId = 'test-studio-id';

      // Set up a studio in the studioStore with completion settings
      const testStudio: Studio = {
        type: 'local',
        id: 'test-studio-id',
        name: 'Test Studio',
        description: 'Test studio for settings',
        systemPrompt: 'Test prompt',
        isSystemPromptChanged: false,
        useAIPrompt: false,
        parameters: {},
        parameterSchema: [],
        completionSettings: studioSettings as CompletionParams,
        source: 'local',
      };
      studioStore.studios.push(testStudio);

      const result = await chatSessionStore.getCurrentCompletionSettings();

      expect(result.temperature).toBe(0.7);
    });

    it('should resolve settings for active session', async () => {
      const sessionSettings: CompletionParams = {
        ...defaultCompletionSettings,
        temperature: 0.9,
      };

      chatSessionStore.activeSessionId = 'test-session';
      chatSessionStore.sessions = [
        {
          id: 'test-session',
          title: 'Test Session',
          date: '2024-01-01',
          messages: [],
          completionSettings: sessionSettings,
          activeStudioId: 'test-studio-id',
          settingsSource: 'custom',
        },
      ];

      const result = await chatSessionStore.getCurrentCompletionSettings();

      expect(result.temperature).toBe(0.9);
    });
  });

  describe('newChatThinkingOverride', () => {
    const makeThinkingStudio = (
      id: string,
      enableThinking: boolean,
      extra: Partial<CompletionParams> = {},
    ): Studio => ({
      type: 'local',
      id,
      name: `Studio ${id}`,
      description: '',
      systemPrompt: '',
      isSystemPromptChanged: false,
      useAIPrompt: false,
      parameters: {},
      parameterSchema: [],
      completionSettings: {
        ...defaultCompletionSettings,
        enable_thinking: enableThinking,
        ...extra,
      } as CompletionParams,
      source: 'local',
    });

    it('override wins over studio in no-session resolve (default studio flips OFF)', async () => {
      studioStore.studios.push(
        makeThinkingStudio('studioX', true, {temperature: 0.5}),
      );
      chatSessionStore.newChatStudioId = 'studioX';
      chatSessionStore.newChatThinkingOverride = false;

      const result = await chatSessionStore.resolveCompletionSettings(
        undefined,
        'studioX',
      );

      // Override wins for enable_thinking.
      expect(result.enable_thinking).toBe(false);
      // Reasoning carrier mirrors the override so the remote wire path honors
      // the OFF intent for the first message of the new chat (not local-only).
      expect(result.reasoning).toEqual({enabled: false});
      // Studio's other completion settings survive — override is single-key.
      expect(result.temperature).toBe(0.5);
    });

    it('override wins over studio in no-session resolve (authored studio flips ON)', async () => {
      // Studio has enable_thinking: false; user flips to true via override.
      studioStore.studios.push(makeThinkingStudio('studioX', false));
      chatSessionStore.newChatStudioId = 'studioX';
      chatSessionStore.newChatThinkingOverride = true;

      const result = await chatSessionStore.resolveCompletionSettings(
        undefined,
        'studioX',
      );

      expect(result.enable_thinking).toBe(true);
      expect(result.reasoning).toEqual({enabled: true});
    });

    it('no-session OFF override carrier yields per-serverType OFF payload', async () => {
      // The whole point of carrying the override on `reasoning`: a brand-new
      // remote chat opened with thinking OFF must produce a real OFF wire
      // payload, not an empty object.
      studioStore.studios.push(makeThinkingStudio('studioRemote', true));
      chatSessionStore.newChatStudioId = 'studioRemote';
      chatSessionStore.newChatThinkingOverride = false;

      const result = await chatSessionStore.resolveCompletionSettings(
        undefined,
        'studioRemote',
      );

      expect(result.reasoning?.enabled).toBe(false);
      expect(
        bodyExtras('llama.cpp', {
          samplers: {},
          reasoning: result.reasoning,
        }),
      ).toEqual({
        reasoning_format: 'auto',
        chat_template_kwargs: {enable_thinking: false},
      });
      expect(
        bodyExtras('Ollama', {
          samplers: {},
          reasoning: result.reasoning,
        }),
      ).toEqual({
        reasoning_effort: 'none',
      });
    });

    it('override is ignored on session-branch resolution (settingsSource studio)', async () => {
      studioStore.studios.push(makeThinkingStudio('studioX', true));
      // Active session with settingsSource='studio' — resolver should
      // return studio's enable_thinking, NOT the no-session override.
      chatSessionStore.sessions = [
        {
          id: 'session-1',
          title: 'Session 1',
          date: '2024-01-01',
          messages: [],
          completionSettings: {
            ...defaultCompletionSettings,
            enable_thinking: true,
          },
          activeStudioId: 'studioX',
          settingsSource: 'studio',
        },
      ];
      chatSessionStore.newChatThinkingOverride = false;

      const result = await chatSessionStore.resolveCompletionSettings(
        'session-1',
        'studioX',
      );

      // Studio's value wins; override is not applied on the session branch.
      expect(result.enable_thinking).toBe(true);
    });

    it('override does NOT strip PACT-derived tools', async () => {
      // Studio advertises a registered talent — resolver should inject
      // tools AND still let the override flip enable_thinking last.
      const studioWithTalent: Studio = {
        ...makeThinkingStudio('studioToolful', true),
        pact: {
          talents: [{name: 'calculate', necessity: 'required'}],
        },
      };
      studioStore.studios.push(studioWithTalent);
      chatSessionStore.newChatStudioId = 'studioToolful';
      chatSessionStore.newChatThinkingOverride = false;

      const result = await chatSessionStore.resolveCompletionSettings(
        undefined,
        'studioToolful',
      );

      expect(result.enable_thinking).toBe(false);
      const tools = (result.tools ?? []) as any[];
      expect(Array.isArray(tools)).toBe(true);
      expect(tools.length).toBeGreaterThan(0);
      // Tools came from the requested talent.
      const toolNames = tools.map((t: any) => t?.function?.name ?? t?.name);
      expect(toolNames).toContain('calculate');
    });
  });
});
