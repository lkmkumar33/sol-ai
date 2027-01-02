import * as RNFS from '@dr.pogodin/react-native-fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {database} from '../database';
import LocalStudio from '../database/models/LocalStudio';
import type {Studio, StudioUpdate} from '../types/studio';
import {
  migrateLegacyStudioToNew,
  type LegacyStudioData,
} from '../utils/studio-migration';
import {CompletionParams} from '../utils/completionTypes';
import {migrateCompletionSettings} from '../utils/completionSettingsVersions';

class StudioRepository {
  // Check if we need to migrate from JSON/AsyncStorage
  async checkAndMigrateFromJSON(): Promise<boolean> {
    try {
      // Check if we've already migrated
      const migrationFlagPath = `${RNFS.DocumentDirectoryPath}/studio-db-migration-complete.flag`;
      const migrationComplete = await RNFS.exists(migrationFlagPath);

      if (migrationComplete) {
        console.log('Studio database migration already completed');
        return false;
      }

      // Check if old AsyncStorage data exists
      const oldData = await AsyncStorage.getItem('StudioStore');

      if (!oldData) {
        // No old data to migrate, mark as complete
        await RNFS.writeFile(migrationFlagPath, 'true');
        return false;
      }

      console.log(
        'Starting studio migration from AsyncStorage to WatermelonDB...',
      );

      // Parse old data
      const parsedData = JSON.parse(oldData);
      const legacyStudios: LegacyStudioData[] = parsedData.studios || [];

      if (legacyStudios.length === 0) {
        // No studios to migrate
        await RNFS.writeFile(migrationFlagPath, 'true');
        return false;
      }

      // Begin database transaction for atomic migration
      await database.write(async () => {
        // Migrate each legacy studio to new format
        for (const legacyStudio of legacyStudios) {
          // Convert legacy studio to new format
          const studio = migrateLegacyStudioToNew(legacyStudio);
          await database.collections
            .get<LocalStudio>('local_studios')
            .create((record: LocalStudio) => {
              record.name = studio.name;
              record.description = studio.description;
              record.thumbnailUrl = studio.thumbnail_url;
              // console.log('Creating studio with description:', studio.description);
              record.systemPrompt = studio.systemPrompt;
              record.originalSystemPrompt = studio.originalSystemPrompt;
              record.isSystemPromptChanged = studio.isSystemPromptChanged;
              record.useAIPrompt = studio.useAIPrompt;
              record.defaultModel = LocalStudio.safeStringify(
                studio.defaultModel,
              );
              record.promptGenerationModel = LocalStudio.safeStringify(
                studio.promptGenerationModel,
              );
              record.generatingPrompt = studio.generatingPrompt;
              record.color = LocalStudio.safeStringify(studio.color);
              record.capabilities = LocalStudio.safeStringify(
                studio.capabilities,
              );
              record.parameters = LocalStudio.safeStringify(studio.parameters);
              record.parameterSchema = LocalStudio.safeStringifyArray(
                studio.parameterSchema || [],
              );
              record.source = 'local';
              record.generationSettings = LocalStudio.safeStringify(
                studio.completionSettings,
              );
            });
        }
      });

      // Mark migration as complete
      await RNFS.writeFile(migrationFlagPath, 'true');

      // Optionally remove old data
      await AsyncStorage.removeItem('StudioStore');

      console.log(
        `Successfully migrated ${legacyStudios.length} studios to database`,
      );
      return true;
    } catch (error) {
      console.error('Error migrating studios from AsyncStorage:', error);
      return false;
    }
  }

  // CRUD Operations

  async getAllStudios(): Promise<Studio[]> {
    try {
      const localStudios = await database.collections
        .get<LocalStudio>('local_studios')
        .query()
        .fetch();

      return localStudios.map(studio => studio.toStudio());
    } catch (error) {
      console.error('Error fetching all studios:', error);
      return [];
    }
  }

  async getStudioById(id: string): Promise<Studio | null> {
    try {
      const localStudio = await database.collections
        .get<LocalStudio>('local_studios')
        .find(id);

      return localStudio.toStudio();
    } catch (error) {
      console.error('Error fetching studio by id:', error);
      return null;
    }
  }

  async createStudio(
    studioData: Omit<Studio, 'id' | 'created_at' | 'updated_at'>,
  ): Promise<Studio> {
    try {
      const newStudio = await database.write(async () => {
        return await database.collections
          .get<LocalStudio>('local_studios')
          .create((record: LocalStudio) => {
            record.name = studioData.name;
            record.description = studioData.description;
            record.thumbnailUrl = studioData.thumbnail_url;
            record.systemPrompt = studioData.systemPrompt;
            record.originalSystemPrompt = studioData.originalSystemPrompt;
            record.isSystemPromptChanged = studioData.isSystemPromptChanged;
            record.useAIPrompt = studioData.useAIPrompt;
            record.defaultModel = LocalStudio.safeStringify(
              studioData.defaultModel,
            );
            record.promptGenerationModel = LocalStudio.safeStringify(
              studioData.promptGenerationModel,
            );
            record.generatingPrompt = studioData.generatingPrompt;
            record.color = LocalStudio.safeStringify(studioData.color);
            record.capabilities = LocalStudio.safeStringify(
              studioData.capabilities,
            );
            record.parameters = LocalStudio.safeStringify(
              studioData.parameters,
            );
            record.parameterSchema = LocalStudio.safeStringifyArray(
              studioData.parameterSchema || [],
            );
            record.source = 'local';
            record.generationSettings = LocalStudio.safeStringify(
              studioData.completionSettings,
            );
            record.pact = LocalStudio.safeStringify(studioData.pact);
            record.greeting = LocalStudio.safeStringify(studioData.greeting);
          });
      });

      return newStudio.toStudio();
    } catch (error) {
      console.error('Error creating studio:', error);
      throw error;
    }
  }

  async updateStudio(
    id: string,
    updates: StudioUpdate,
  ): Promise<Studio | null> {
    try {
      const updatedStudio = await database.write(async () => {
        const localStudio = await database.collections
          .get<LocalStudio>('local_studios')
          .find(id);

        return await localStudio.update((record: LocalStudio) => {
          if (updates.name !== undefined) {
            record.name = updates.name;
          }
          if (updates.description !== undefined) {
            record.description = updates.description;
          }
          if (updates.thumbnail_url !== undefined) {
            record.thumbnailUrl = updates.thumbnail_url;
          }
          if (updates.systemPrompt !== undefined) {
            record.systemPrompt = updates.systemPrompt;
          }
          if (updates.originalSystemPrompt !== undefined) {
            record.originalSystemPrompt = updates.originalSystemPrompt;
          }
          if (updates.isSystemPromptChanged !== undefined) {
            record.isSystemPromptChanged = updates.isSystemPromptChanged;
          }
          if (updates.useAIPrompt !== undefined) {
            record.useAIPrompt = updates.useAIPrompt;
          }
          if (updates.defaultModel !== undefined) {
            record.defaultModel = LocalStudio.safeStringify(
              updates.defaultModel,
            );
          }
          if (updates.promptGenerationModel !== undefined) {
            record.promptGenerationModel = LocalStudio.safeStringify(
              updates.promptGenerationModel,
            );
          }
          if (updates.generatingPrompt !== undefined) {
            record.generatingPrompt = updates.generatingPrompt;
          }
          if (updates.color !== undefined) {
            record.color = LocalStudio.safeStringify(updates.color);
          }
          if (updates.capabilities !== undefined) {
            record.capabilities = LocalStudio.safeStringify(
              updates.capabilities,
            );
          }
          if (updates.parameters !== undefined) {
            record.parameters = LocalStudio.safeStringify(updates.parameters);
          }
          if (updates.parameterSchema !== undefined) {
            record.parameterSchema = LocalStudio.safeStringifyArray(
              updates.parameterSchema,
            );
          }
          record.source = 'local';
          if (updates.completionSettings !== undefined) {
            record.generationSettings = LocalStudio.safeStringify(
              updates.completionSettings,
            );
          }
          if (updates.pact !== undefined) {
            record.pact = LocalStudio.safeStringify(updates.pact);
          }
          if (updates.greeting !== undefined) {
            record.greeting = LocalStudio.safeStringify(updates.greeting);
          }
        });
      });

      return updatedStudio.toStudio();
    } catch (error) {
      console.error('StudioRepository: Error updating studio:', error);
      return null;
    }
  }

  async deleteStudio(id: string): Promise<boolean> {
    try {
      await database.write(async () => {
        const localStudio = await database.collections
          .get<LocalStudio>('local_studios')
          .find(id);

        await localStudio.destroyPermanently();
      });

      return true;
    } catch (error) {
      console.error('Error deleting studio:', error);
      return false;
    }
  }

  // Query methods for filtering
  async getLocalStudios(): Promise<Studio[]> {
    try {
      const localStudios = await database.collections
        .get<LocalStudio>('local_studios')
        .query()
        .fetch();

      return localStudios.map(studio => studio.toStudio());
    } catch (error) {
      console.error('Error fetching local studios:', error);
      return [];
    }
  }

  async getVideoStudios(): Promise<Studio[]> {
    try {
      const allStudios = await this.getAllStudios();
      return allStudios.filter(studio => studio.capabilities?.video === true);
    } catch (error) {
      console.error('Error fetching video studios:', error);
      return [];
    }
  }

  /**
   * Reset migration flag to force re-migration (for dev/testing purposes)
   */
  async resetMigration(): Promise<void> {
    try {
      const migrationFlagPath = `${RNFS.DocumentDirectoryPath}/studio-db-migration-complete.flag`;
      const exists = await RNFS.exists(migrationFlagPath);

      if (exists) {
        await RNFS.unlink(migrationFlagPath);
        console.log('Studio migration flag reset successfully');
      }

      // Also clear all local studios from database
      await database.write(async () => {
        const allStudios = await database.collections
          .get<LocalStudio>('local_studios')
          .query()
          .fetch();

        for (const studio of allStudios) {
          await studio.destroyPermanently();
        }
      });

      console.log('All local studios cleared from database');
    } catch (error) {
      console.error('Error resetting studio migration:', error);
      throw error;
    }
  }

  // Get completion settings for a specific studio
  async getStudioCompletionSettings(
    studioId: string,
  ): Promise<CompletionParams | undefined> {
    try {
      const studio = (await database.collections
        .get('local_studios')
        .find(studioId)) as LocalStudio;

      const settings = studio.completionSettingsObject;
      if (settings) {
        // Ensure settings are migrated to the latest version
        return migrateCompletionSettings(settings);
      }
      return undefined;
    } catch (error) {
      console.error('Error getting studio completion settings:', error);
      return undefined;
    }
  }

  // Update completion settings for a specific studio
  async updateStudioCompletionSettings(
    studioId: string,
    settings: CompletionParams,
  ): Promise<void> {
    try {
      await database.write(async () => {
        const studio = (await database.collections
          .get('local_studios')
          .find(studioId)) as LocalStudio;

        // Ensure settings have a version
        const migratedSettings = migrateCompletionSettings(settings);

        await studio.update((record: any) => {
          record.generationSettings =
            LocalStudio.safeStringify(migratedSettings);
        });
      });
    } catch (error) {
      console.error('Error updating studio completion settings:', error);
      throw error;
    }
  }

  // Clear completion settings for a specific studio (reset to defaults)
  async clearStudioCompletionSettings(studioId: string): Promise<void> {
    try {
      await database.write(async () => {
        const studio = (await database.collections
          .get('local_studios')
          .find(studioId)) as LocalStudio;

        await studio.update((record: any) => {
          record.generationSettings = undefined;
        });
      });
    } catch (error) {
      console.error('Error clearing studio completion settings:', error);
      throw error;
    }
  }
}

export const studioRepository = new StudioRepository();
export default StudioRepository;
