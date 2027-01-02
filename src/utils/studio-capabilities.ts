import type {Studio, StudioCapabilities} from '../types/studio';

/**
 * Clean capability detection functions
 * No inference, only explicit capability checks
 */

export const hasVideoCapability = (studio: Studio): boolean => {
  return studio.capabilities?.video === true;
};

export const hasMultimodalCapability = (studio: Studio): boolean => {
  return studio.capabilities?.multimodal === true;
};

export const hasRealtimeCapability = (studio: Studio): boolean => {
  return studio.capabilities?.realtime === true;
};

export const hasAudioCapability = (studio: Studio): boolean => {
  return studio.capabilities?.audio === true;
};

export const hasWebCapability = (studio: Studio): boolean => {
  return studio.capabilities?.web === true;
};

export const hasCodeCapability = (studio: Studio): boolean => {
  return studio.capabilities?.code === true;
};

export const hasMemoryCapability = (studio: Studio): boolean => {
  return studio.capabilities?.memory === true;
};

export const hasToolsCapability = (studio: Studio): boolean => {
  return studio.capabilities?.tools === true;
};

/**
 * Get all active capabilities for a studio
 */
export const getActiveCapabilities = (studio: Studio): string[] => {
  if (!studio.capabilities) {
    return [];
  }

  return Object.entries(studio.capabilities)
    .filter(([_, enabled]) => enabled === true)
    .map(([capability, _]) => capability);
};

/**
 * Check if studio has any capabilities
 */
export const hasAnyCapabilities = (studio: Studio): boolean => {
  return getActiveCapabilities(studio).length > 0;
};

/**
 * Create capabilities object from legacy studio type
 * Clean, explicit mapping with no inference
 */
export const createCapabilitiesFromLegacyType = (
  legacyType: 'assistant' | 'roleplay' | 'video',
): StudioCapabilities => {
  switch (legacyType) {
    case 'video':
      return {
        video: true,
        multimodal: true,
      };
    case 'assistant':
    case 'roleplay':
    default:
      return {}; // No special capabilities
  }
};
