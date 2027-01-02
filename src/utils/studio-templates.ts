import type {Studio} from '../types/studio';
import {
  ASSISTANT_SCHEMA,
  ROLEPLAY_SCHEMA,
  VIDEO_SCHEMA,
  ROLEPLAY_DEFAULT_TEMPLATE,
} from '../types/studio';

/**
 * Factory functions for creating new studio objects with appropriate defaults.
 * These functions provide pre-configured studio objects that can be passed to StudioSheet
 * for both creation and editing scenarios.
 */

/**
 * Creates a new assistant studio object with default values.
 * Assistant studios have no custom parameters and use a simple system prompt.
 */
export const createNewAssistantStudio = (): Partial<Studio> => ({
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

/**
 * Creates a new roleplay studio object with default values.
 * Roleplay studios use a parameterized template system with predefined parameters.
 */
export const createNewRoleplayStudio = (): Partial<Studio> => ({
  type: 'local',
  name: '',
  description: '',
  systemPrompt: ROLEPLAY_DEFAULT_TEMPLATE,
  originalSystemPrompt: ROLEPLAY_DEFAULT_TEMPLATE,
  isSystemPromptChanged: false,
  useAIPrompt: false,
  parameters: {
    world: '',
    location: '',
    aiRole: '',
    userRole: '',
    situation: '',
    toneStyle: '',
  },
  parameterSchema: ROLEPLAY_SCHEMA,
  source: 'local',
  capabilities: {},
});

/**
 * Creates a new video studio object with default values.
 * Video studios have video capabilities and a configurable capture interval.
 */
export const createNewVideoStudio = (): Partial<Studio> => ({
  type: 'local',
  name: '',
  description: '',
  systemPrompt:
    'You are Lookie, an AI assistant giving real-time, concise descriptions of a video feed. Use few words. If unsure, say so clearly.',
  originalSystemPrompt:
    'You are Lookie, an AI assistant giving real-time, concise descriptions of a video feed. Use few words. If unsure, say so clearly.',
  isSystemPromptChanged: false,
  useAIPrompt: false,
  parameters: {
    captureInterval: '3000', // Default 3 second interval
  },
  parameterSchema: VIDEO_SCHEMA,
  source: 'local',
  capabilities: {
    video: true,
  },
});

/**
 * Helper function to create a studio object for editing.
 * This ensures the studio object has all required fields for the form.
 */
export const prepareStudioForEditing = (studio: Studio): Partial<Studio> => {
  return {
    ...studio,
    // Ensure all required form fields are present
    description: studio.description || '',
    originalSystemPrompt: studio.originalSystemPrompt || studio.systemPrompt,
    parameters: studio.parameters || {},
    parameterSchema: studio.parameterSchema || [],
    capabilities: studio.capabilities || {},
  };
};
