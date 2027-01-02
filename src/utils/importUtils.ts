import * as RNFS from '@dr.pogodin/react-native-fs';
import {readAttachments} from './attachments';
import {
  isErrorWithCode,
  pick,
  types,
  errorCodes,
} from '@react-native-documents/picker';
import {Platform} from 'react-native';
import {v4 as uuidv4} from 'uuid';
import 'react-native-get-random-values';

import {chatSessionRepository} from '../repositories/ChatSessionRepository';
import {
  AgentStep,
  AgentToolCall,
  AgentToolCallMetrics,
  AgentToolOutcome,
  MessageType,
} from './types';
import {CompletionParams} from './completionTypes';
import {migrateCompletionSettings} from './completionSettingsVersions';
import {studioStore} from '../store';
import {getAbsoluteThumbnailPath, isRemoteThumbnailUrl} from './imageUtils';
import {isAllowedChatImageUri} from './chatImageUri';
import type {Studio, ParameterDefinition} from '../types/studio';
import type {
  TalentResult,
  WebSearchResultItem,
} from '../services/talents/types';

/**
 * Interface for imported chat session data
 */
export interface ImportedChatSession {
  id: string;
  title: string;
  date: string;
  messages: ImportedMessage[];
  completionSettings: CompletionParams;
  activeStudioId?: string;
}

/**
 * Interface for imported message data
 */
export interface ImportedMessage {
  id: string;
  author: string;
  text?: string;
  type: string;
  metadata?: Record<string, any>;
  createdAt?: number;
}

/**
 * Pick a JSON file using document picker
 */
export const pickJsonFile = async (): Promise<string | null> => {
  try {
    const res = await pick({
      type: Platform.OS === 'ios' ? 'public.json' : [types.allFiles],
    });

    if (res && res.length > 0) {
      const file = res[0];

      // Check if it's a JSON file
      if (
        !file.name?.toLowerCase().endsWith('.json') &&
        !file.type?.includes('json')
      ) {
        throw new Error('Selected file is not a JSON file');
      }

      return file.uri;
    }
    return null;
  } catch (err: any) {
    if (isErrorWithCode(err)) {
      switch (err.code) {
        case errorCodes.IN_PROGRESS:
          console.warn(
            'user attempted to present a picker, but a previous one was already presented',
          );
          break;
        case errorCodes.UNABLE_TO_OPEN_FILE_TYPE:
          throw new Error('unable to open file type');
        case errorCodes.OPERATION_CANCELED:
          // ignore
          return null;
        default:
          console.error(err);
          throw new Error('unknown error');
      }
    }
    throw err;
  }
};

/**
 * Read and parse a JSON file
 */
export const readJsonFile = async (fileUri: string): Promise<any> => {
  try {
    const fileContent = await RNFS.readFile(fileUri, 'utf8');
    return JSON.parse(fileContent);
  } catch (error) {
    console.error('Error reading or parsing JSON file:', error);
    throw new Error('Failed to read or parse the selected file');
  }
};

/**
 * Validate imported chat session data
 */
export const validateImportedData = (
  data: any,
): ImportedChatSession | ImportedChatSession[] => {
  // Check if it's an array or a single object
  if (Array.isArray(data)) {
    // Validate each session in the array
    return data.map(session => validateSingleSession(session));
  } else {
    // Validate a single session
    return validateSingleSession(data);
  }
};

/**
 * Validate a single chat session
 */
const validateSingleSession = (session: any): ImportedChatSession => {
  // Check required fields
  if (!session.title || typeof session.title !== 'string') {
    throw new Error('Invalid session: missing or invalid title');
  }

  if (!session.date || typeof session.date !== 'string') {
    // If date is missing, create a new one
    session.date = new Date().toISOString();
  }

  if (!session.messages || !Array.isArray(session.messages)) {
    session.messages = [];
  }

  // Validate messages
  session.messages = session.messages.map((msg: any) => {
    if (!msg.id) {
      msg.id = uuidv4();
    }

    if (!msg.author) {
      throw new Error('Invalid message: missing author');
    }

    if (!msg.type) {
      msg.type = 'text';
    }

    if (!msg.createdAt) {
      msg.createdAt = Date.now();
    }

    if (msg.metadata?.imageUris !== undefined) {
      msg.metadata.imageUris = Array.isArray(msg.metadata.imageUris)
        ? msg.metadata.imageUris.filter(isAllowedChatImageUri)
        : [];
    }

    if (msg.metadata?.attachments !== undefined) {
      msg.metadata.attachments = readAttachments(msg.metadata);
    }

    return msg;
  });

  // Ensure completionSettings exists
  if (!session.completionSettings) {
    session.completionSettings = {};
  }

  // Migrate completion settings to latest version
  session.completionSettings = migrateCompletionSettings(
    session.completionSettings,
  );

  // Generate a new ID if not present or to avoid conflicts
  if (!session.id) {
    session.id = uuidv4();
  }

  return session as ImportedChatSession;
};

/**
 * Import chat sessions from a JSON file
 */
export const importChatSessions = async (): Promise<number> => {
  try {
    // Pick a JSON file
    const fileUri = await pickJsonFile();
    if (!fileUri) {
      return 0; // User cancelled
    }

    // Read and parse the file
    const data = await readJsonFile(fileUri);

    // Validate the data
    const validatedData = validateImportedData(data);

    // Import the sessions
    if (Array.isArray(validatedData)) {
      // Import multiple sessions
      let importedCount = 0;
      for (const session of validatedData) {
        await importSingleSession(session);
        importedCount++;
      }
      return importedCount;
    } else {
      // Import a single session
      await importSingleSession(validatedData);
      return 1;
    }
  } catch (error) {
    console.error('Error importing chat sessions:', error);
    throw error;
  }
};

const isPlainObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === 'string';

const isNumber = (value: unknown): value is number => typeof value === 'number';

const arrayOf =
  <T>(isItem: (item: unknown) => item is T) =>
  (value: unknown): value is T[] =>
    Array.isArray(value) && value.every(isItem);

const isAbsentOr = <T>(
  value: unknown,
  isPresent: (item: unknown) => item is T,
): value is T | null | undefined => value == null || isPresent(value);

const isToolCallMetrics = (value: unknown): value is AgentToolCallMetrics =>
  isPlainObject(value) && isNumber(value.tokens) && isNumber(value.durationMs);

const isToolCall = (value: unknown): value is AgentToolCall =>
  isPlainObject(value) &&
  isString(value.id) &&
  isPlainObject(value.function) &&
  isString(value.function.name) &&
  (isString(value.function.arguments) ||
    isPlainObject(value.function.arguments)) &&
  isAbsentOr(value.metrics, isToolCallMetrics);

const isSearchHit = (value: unknown): value is WebSearchResultItem =>
  isPlainObject(value) &&
  isString(value.url) &&
  isString(value.title) &&
  isString(value.snippet);

const hasResultFields = (result: Record<string, any>): boolean => {
  switch (result.type) {
    case 'html':
      return isString(result.html) && isAbsentOr(result.title, isString);
    case 'text':
      return isAbsentOr(result.links, arrayOf(isString));
    case 'search':
      return isString(result.query) && arrayOf(isSearchHit)(result.results);
    case 'audio':
      return isString(result.audioUri);
    case 'error':
      return isString(result.errorMessage);
    default:
      return false;
  }
};

const isTalentResult = (value: unknown): value is TalentResult =>
  isPlainObject(value) && isString(value.summary) && hasResultFields(value);

const isToolOutcome = (value: unknown): value is AgentToolOutcome =>
  isPlainObject(value) &&
  isString(value.callId) &&
  isString(value.toolName) &&
  isString(value.responseContent) &&
  isTalentResult(value.result);

const isAgentStep = (step: unknown): step is AgentStep =>
  isPlainObject(step) &&
  isAbsentOr(step.content, isString) &&
  isAbsentOr(step.reasoningContent, isString) &&
  isAbsentOr(step.toolCalls, arrayOf(isToolCall)) &&
  isAbsentOr(step.toolOutcomes, arrayOf(isToolOutcome));

const importedSteps = (steps: unknown, text?: string): AgentStep[] => {
  const valid = Array.isArray(steps) ? steps.filter(isAgentStep) : [];
  if (valid.length > 0) {
    return valid;
  }
  return typeof text === 'string' && text.length > 0 ? [{content: text}] : [];
};

const toMessage = (msg: ImportedMessage): MessageType.Any => {
  const base = {
    id: msg.id,
    author: {id: msg.author},
    createdAt: msg.createdAt || Date.now(),
  };
  if (msg.type === 'assistant_turn') {
    const {steps, ...metadata} = isPlainObject(msg.metadata)
      ? msg.metadata
      : {};
    return {
      ...base,
      type: 'assistant_turn',
      steps: importedSteps(steps, msg.text),
      metadata,
    };
  }
  return {
    ...base,
    text: msg.text || '',
    type: msg.type as any,
    metadata: msg.metadata || {},
  } as MessageType.Any;
};

/**
 * Import a single chat session
 */
const importSingleSession = async (
  session: ImportedChatSession,
): Promise<void> => {
  try {
    const messages = session.messages.map(toMessage);

    // Create a new session in the database
    await chatSessionRepository.createSession(
      session.title,
      messages,
      session.completionSettings,
      session.activeStudioId,
    );
  } catch (error) {
    console.error('Error importing single session:', error);
    throw error;
  }
};

/**
 * Interface (Data Transfer Object (DTO)) for imported studio data (format v2.0)
 */
export interface ImportedStudio {
  version: string;
  id: string;
  name: string;
  description?: string;
  thumbnail_url?: string;
  thumbnail_data?: string; // Base64 embedded image data
  systemPrompt: string;
  originalSystemPrompt?: string;
  isSystemPromptChanged: boolean;
  useAIPrompt: boolean;
  defaultModel?: any;
  promptGenerationModel?: any;
  generatingPrompt?: string;
  color?: [string, string];
  capabilities?: any;
  // Talent set + greeting; round-tripped from exportUtils since migration v7+
  // promoted them to first-class persisted state. Optional on read so legacy
  // exports without these fields still validate.
  pact?: Studio['pact'];
  greeting?: Studio['greeting'];
  parameters: Record<string, any>;
  parameterSchema: ParameterDefinition[];
  source?: 'local';
  generation_settings?: any;
  created_at?: string;
  updated_at?: string;
}

/**
 * Import studios from a JSON file (single or multiple)
 */
export const importStudios = async (): Promise<number> => {
  try {
    // Pick a JSON file
    const fileUri = await pickJsonFile();
    if (!fileUri) {
      return 0;
    }

    const data = await readJsonFile(fileUri);
    const validatedData = validateImportedStudioData(data);

    if (Array.isArray(validatedData)) {
      let importedCount = 0;
      for (const studio of validatedData) {
        await importSingleStudio(studio);
        importedCount++;
      }
      return importedCount;
    } else {
      await importSingleStudio(validatedData);
      return 1;
    }
  } catch (error) {
    console.error('Error importing studios:', error);
    throw error;
  }
};

/**
 * Validate imported studio data (handles both legacy and modern formats)
 */
export const validateImportedStudioData = (
  data: any,
): ImportedStudio | ImportedStudio[] => {
  // Check if it's an array or a single object
  if (Array.isArray(data)) {
    // Validate each studio in the array
    return data.map(studio => validateSingleStudio(studio));
  } else {
    // Validate a single studio
    return validateSingleStudio(data);
  }
};

/**
 * Validate a single studio (modern format v2.0+ only)
 */
const validateSingleStudio = (studio: any): ImportedStudio => {
  // Check required fields
  if (!studio.name || typeof studio.name !== 'string') {
    throw new Error('Import failed: Invalid studio data');
  }

  if (!studio.systemPrompt || typeof studio.systemPrompt !== 'string') {
    throw new Error('Import failed: Invalid studio data');
  }

  if (!studio.version || !studio.version.startsWith('2.')) {
    throw new Error('Import failed: Unsupported format');
  }

  if (typeof studio.useAIPrompt !== 'boolean') {
    studio.useAIPrompt = false;
  }

  if (typeof studio.isSystemPromptChanged !== 'boolean') {
    studio.isSystemPromptChanged = false;
  }

  if (!studio.parameters || typeof studio.parameters !== 'object') {
    studio.parameters = {};
  }

  if (!studio.parameterSchema || !Array.isArray(studio.parameterSchema)) {
    studio.parameterSchema = [];
  }

  if (!studio.source) {
    studio.source = 'local';
  }

  if (!studio.id) {
    studio.id = uuidv4();
  }

  return studio as ImportedStudio;
};

/**
 * Save base64 image data as a local file
 */
const saveBase64Image = async (
  base64Data: string,
  studioId: string,
): Promise<string> => {
  // Extract extension and base64 content from data URL
  const extensionMatch = base64Data.match(/^data:image\/([a-z]+);base64,/);
  const fileExtension = extensionMatch ? extensionMatch[1] : 'jpg'; // Fallback to jpg
  const base64Content = base64Data.replace(/^data:image\/[a-z]+;base64,/, '');

  // Use same directory and naming convention as imageUtils.ts
  const STUDIO_IMAGES_DIR = `${RNFS.DocumentDirectoryPath}/studio-images`;
  const fileName = `${studioId}_thumbnail.${fileExtension}`;
  const filePath = getAbsoluteThumbnailPath(fileName);
  if (!filePath) {
    throw new Error(`Invalid thumbnail filename: ${fileName}`);
  }

  // Ensure directory exists (same as imageUtils.ts)
  const exists = await RNFS.exists(STUDIO_IMAGES_DIR);
  if (!exists) {
    await RNFS.mkdir(STUDIO_IMAGES_DIR);
  }

  // Write base64 data to file
  await RNFS.writeFile(filePath, base64Content, 'base64');

  // Return filename for storage
  return fileName;
};

const keepRemoteThumbnailUrl = (url: unknown): string | undefined =>
  typeof url === 'string' && isRemoteThumbnailUrl(url) ? url : undefined;

/**
 * Transform imported studio to the format expected by studioStore.createStudio
 */
const transformImportStudio = async (
  studio: ImportedStudio,
): Promise<Omit<Studio, 'id' | 'created_at' | 'updated_at'>> => {
  // Handle thumbnail image - save base64 data as local file if present
  let thumbnailUrl = keepRemoteThumbnailUrl(studio.thumbnail_url);

  if (studio.thumbnail_data) {
    try {
      // Generate new ID for this imported studio to avoid conflicts
      const newStudioId = uuidv4();
      thumbnailUrl = await saveBase64Image(studio.thumbnail_data, newStudioId);
    } catch (error) {
      console.warn('Failed to save imported thumbnail:', error);
      thumbnailUrl = undefined; // Fall back to no thumbnail
    }
  }

  return {
    type: 'local',
    name: studio.name,
    description: studio.description,
    thumbnail_url: thumbnailUrl,
    systemPrompt: studio.systemPrompt,
    originalSystemPrompt: studio.originalSystemPrompt,
    isSystemPromptChanged: studio.isSystemPromptChanged,
    useAIPrompt: studio.useAIPrompt,
    defaultModel: studio.defaultModel,
    promptGenerationModel: studio.promptGenerationModel,
    generatingPrompt: studio.generatingPrompt,
    color: studio.color,
    capabilities: studio.capabilities || {},
    pact: studio.pact,
    greeting: studio.greeting,
    parameters: studio.parameters,
    parameterSchema: studio.parameterSchema,
    source: 'local',
    completionSettings: studio.generation_settings,
  };
};

/**
 * Import a single studio
 */
const importSingleStudio = async (studio: ImportedStudio): Promise<void> => {
  try {
    const studioData = await transformImportStudio(studio);

    await studioStore.createStudio(studioData);
  } catch (error) {
    console.error('Error importing single studio:', error);
    throw error;
  }
};
