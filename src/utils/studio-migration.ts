import {v4 as uuidv4} from 'uuid';
import type {Studio, LegacyStudioType} from '../types/studio';
import {createCapabilitiesFromLegacyType} from './studio-capabilities';
import {ROLEPLAY_SCHEMA, ASSISTANT_SCHEMA, VIDEO_SCHEMA} from '../types/studio';
import {Model} from './types';

// Migration-specific types (moved from StudiosSheets/types.ts)
export enum StudioType {
  ROLEPLAY = 'roleplay',
  ASSISTANT = 'assistant',
  VIDEO = 'video',
}

// Base type for common fields
interface BaseFormData {
  id?: string;
  name: string;
  defaultModel?: Model;
  useAIPrompt: boolean;
  systemPrompt: string;
  originalSystemPrompt?: string;
  isSystemPromptChanged: boolean;
  color?: [string, string];
  promptGenerationModel?: Model;
  generatingPrompt?: string;
}

// Assistant-specific type
export interface AssistantFormData extends BaseFormData {
  studioType: StudioType.ASSISTANT;
}

// Roleplay-specific type
export interface RoleplayFormData extends BaseFormData {
  studioType: StudioType.ROLEPLAY;
  world: string;
  location: string;
  aiRole: string;
  userRole: string;
  situation: string;
  toneStyle: string;
}

// Video-specific type
export interface VideoStudioFormData extends BaseFormData {
  studioType: StudioType.VIDEO;
  captureInterval: number; // Interval in milliseconds between frame captures
}

// Type for legacy studio data
export type LegacyStudioData =
  | AssistantFormData
  | RoleplayFormData
  | VideoStudioFormData;

/**
 * Migrates a legacy studio to the new format
 */
export function migrateLegacyStudioToNew(
  legacyStudio: LegacyStudioData,
): Studio {
  const baseStudio: Omit<Studio, 'parameters' | 'parameterSchema'> = {
    type: 'local',
    id: legacyStudio.id || uuidv4(),
    name: legacyStudio.name,
    systemPrompt: legacyStudio.systemPrompt,
    originalSystemPrompt: legacyStudio.originalSystemPrompt,
    isSystemPromptChanged: legacyStudio.isSystemPromptChanged,
    useAIPrompt: legacyStudio.useAIPrompt,
    defaultModel: legacyStudio.defaultModel,
    promptGenerationModel: legacyStudio.promptGenerationModel,
    generatingPrompt: legacyStudio.generatingPrompt,
    color: legacyStudio.color,
    capabilities: createCapabilitiesFromLegacyType(legacyStudio.studioType),
    source: 'local',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  switch (legacyStudio.studioType) {
    case 'roleplay':
      return {
        ...baseStudio,
        parameters: {
          world: legacyStudio.world,
          location: legacyStudio.location,
          aiRole: legacyStudio.aiRole,
          userRole: legacyStudio.userRole,
          situation: legacyStudio.situation,
          toneStyle: legacyStudio.toneStyle,
        },
        parameterSchema: ROLEPLAY_SCHEMA,
      };

    case 'assistant':
      return {
        ...baseStudio,
        parameters: {},
        parameterSchema: ASSISTANT_SCHEMA,
      };

    case 'video':
      return {
        ...baseStudio,
        parameters: {
          captureInterval: legacyStudio.captureInterval?.toString() || '3000',
        },
        parameterSchema: VIDEO_SCHEMA,
      };

    default:
      // Fallback for unknown types
      return {
        ...baseStudio,
        parameters: {},
        parameterSchema: [],
      };
  }
}

/**
 * Detects the legacy studio type from a studio using capabilities and schema
 * Clean detection without parameter inference
 */
export function detectLegacyStudioType(studio: Studio): LegacyStudioType {
  // First check capabilities (most reliable)
  if (studio.capabilities?.video === true) {
    return 'video';
  }

  // Then check if schema matches known legacy schemas
  if (schemasEqual(studio.parameterSchema, ROLEPLAY_SCHEMA)) {
    return 'roleplay';
  }
  if (schemasEqual(studio.parameterSchema, VIDEO_SCHEMA)) {
    return 'video';
  }
  if (schemasEqual(studio.parameterSchema, ASSISTANT_SCHEMA)) {
    return 'assistant';
  }

  // Default to assistant
  return 'assistant';
}

/**
 * Get legacy studio type for UI components (backward compatibility)
 * This is only used for determining which UI template to show
 */
export function getLegacyStudioTypeForUI(studio: Studio): LegacyStudioType {
  return detectLegacyStudioType(studio);
}

/**
 * Helper function to compare parameter schemas
 */
function schemasEqual(schema1: any[], schema2: any[]): boolean {
  if (schema1.length !== schema2.length) {
    return false;
  }

  return schema1.every((param1, index) => {
    const param2 = schema2[index];
    return param1.key === param2.key && param1.type === param2.type;
  });
}
