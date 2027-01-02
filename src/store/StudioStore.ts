/**
 * StudioStore - Dynamic Parameter Studio Store
 *
 * This is the new studio store that replaces the legacy StudioStore with a flexible,
 * schema-driven approach that supports dynamic parameters and custom studio types.
 *
 * KEY FEATURES:
 * - Dynamic parameter schemas: Create studios with any custom parameters
 * - Unified UI: Single StudioSheet component works for all studio types
 * - Extensible: Easy to add new parameter types (text, select, datetime_tag)
 * - Migration: Automatically migrates data from legacy StudioStore on startup
 *
 * @see src/types/studio.ts for type definitions
 * @see src/utils/studio-migration.ts for migration utilities
 * @see src/components/StudiosSheets/StudioSheet.tsx for unified UI component
 */

import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {studioRepository} from '../repositories/StudioRepository';

import {registerDefaultTalents} from '../services/talents';
import {LOOKIE_DEFAULT_MODEL} from './builtinStudioModels';
import {hashPrompt, PREVIOUS_PROMPT_HASHES} from './builtinPromptUpgrade';
import {SOL_STUDIO} from './solStudio';
import {VIDYA_STUDIO} from './vidyaStudio';

import type {Studio, StudioUpdate} from '../types/studio';

import {deleteStudioThumbnail} from '../utils/imageUtils';

// Track each built-in separately so future defaults can still be introduced.
// TODO: when adding another built-in studio, extract a shared seed-once helper
// (check key, find existing, create, set key) instead of a third copy.
const LOOKIE_SEEDED_KEY = 'StudioStore.builtin.Lookie.seeded';
const PIP_SEEDED_KEY = 'StudioStore.builtin.Pip.seeded';
const SOL_SEEDED_KEY = 'StudioStore.builtin.SOL.seeded';
const VIDYA_SEEDED_KEY = 'StudioStore.builtin.Vidya.seeded';

class StudioStore {
  // Core studios storage
  studios: Studio[] = [];

  // Migration state
  isMigrating: boolean = false;
  migrationComplete: boolean = false;
  migrationVersion: string = '1.0';

  readonly ready: Promise<void>;

  constructor() {
    makeAutoObservable<StudioStore>(this, {ready: false});
    this.ready = this.initialize();
    console.log('Studio store initialized');
    console.log('Studios number: ', this.studios.length);
  }

  async initialize() {
    try {
      runInAction(() => {
        this.isMigrating = true;
      });

      // Migrate from JSON/AsyncStorage to database
      await studioRepository.checkAndMigrateFromJSON();

      // Load studios from database
      await this.loadStudiosFromDatabase();

      // Initialize Lookie studio after database is loaded
      await this.initializeLookieStudio();

      // Initialize Pip studio (idempotent — see initializePipStudio).
      await this.initializePipStudio();

      await this.initializeSolStudio();

      // Vidya is an independent English-teacher Studio; it never changes SOL.
      await this.initializeVidyaStudio();

      await this.upgradeBuiltinPrompt(SOL_STUDIO);
      await this.upgradeBuiltinPrompt(VIDYA_STUDIO);

      // Register talent engines (idempotent)
      registerDefaultTalents();

      console.log('Studio store initialization completed');

      runInAction(() => {
        this.isMigrating = false;
        this.migrationComplete = true;
      });
    } catch (error) {
      console.error('Failed to initialize studio store:', error);
      runInAction(() => {
        this.isMigrating = false;
        this.migrationComplete = false;
      });
    }
  }

  /**
   * Load studios from database into MobX store
   */
  private async loadStudiosFromDatabase() {
    try {
      const studios = await studioRepository.getAllStudios();
      runInAction(() => {
        this.studios = studios;
      });
    } catch (error) {
      console.error('Error loading studios from database:', error);
    }
  }

  // Core unified studio management methods

  /**
   * Adds a studio to both repository and store (handles persistence + state)
   * This is the ONLY method that should handle repository + store updates
   */
  private addStudio = async (
    studioData: Omit<Studio, 'id' | 'created_at' | 'updated_at'>,
  ): Promise<Studio> => {
    const savedStudio = await studioRepository.createStudio(studioData);

    runInAction(() => {
      this.studios.push(savedStudio);
    });

    return savedStudio;
  };

  /**
   * Creates a new studio
   */
  createStudio = async (
    studioData: Omit<Studio, 'id' | 'created_at' | 'updated_at'>,
  ): Promise<Studio> => {
    return this.addStudio(studioData);
  };

  /**
   * Updates an existing studio
   */
  updateStudio = async (id: string, updates: StudioUpdate): Promise<void> => {
    try {
      const updatedStudio = await studioRepository.updateStudio(id, updates);
      if (updatedStudio) {
        runInAction(() => {
          const studioIndex = this.studios.findIndex(p => p.id === id);
          if (studioIndex !== -1) {
            this.studios[studioIndex] = updatedStudio;
          }
        });
      } else {
        throw new Error('Failed to update studio - no updated studio returned');
      }
    } catch (error) {
      console.error('Error updating studio:', error);
      throw error; // Re-throw so calling code can handle it
    }
  };

  /**
   * Deletes a studio
   */
  deleteStudio = async (id: string): Promise<void> => {
    try {
      // Find the studio to get its thumbnail path before deletion
      const studioIndex = this.studios.findIndex(p => p.id === id);
      const studio = studioIndex !== -1 ? this.studios[studioIndex] : null;

      const success = await studioRepository.deleteStudio(id);
      if (success) {
        // Clean up local thumbnail image if it exists
        if (studio?.thumbnail_url) {
          try {
            await deleteStudioThumbnail(studio.thumbnail_url);
          } catch (imageError) {
            console.warn('Failed to delete thumbnail image:', imageError);
            // Don't fail the entire deletion if image cleanup fails
          }
        }

        runInAction(() => {
          if (studioIndex !== -1) {
            this.studios.splice(studioIndex, 1);
          }
        });
      }
    } catch (error) {
      console.error('Error deleting studio:', error);
    }
  };

  /**
   * Gets all studios
   */
  getStudios = (): Studio[] => {
    return this.studios;
  };

  /**
   * Gets a studio by ID
   */
  getStudioById = (id: string): Studio | undefined => {
    return this.studios.find(p => p.id === id);
  };

  /** Local-only Sol Studio collection helpers. */
  getLocalStudios = () => this.studios;

  getVideoStudios = () =>
    this.studios.filter(studio => studio.capabilities?.video === true);

  getAllStudios = () => this.studios;

  /**
   * Seed the default "Lookie" VideoStudio once. After the first launch that
   * records the seed, deletions and renames are preserved; on that launch a
   * missing Lookie is created (installs that predate the key included).
   */
  private async initializeLookieStudio(): Promise<void> {
    try {
      if ((await AsyncStorage.getItem(LOOKIE_SEEDED_KEY)) === 'true') {
        return;
      }

      // Check if Lookie already exists
      const lookieStudio = this.studios.find(
        p => p.capabilities?.video === true && p.name === 'Lookie',
      );

      if (!lookieStudio) {
        console.log('Creating default Lookie studio...');

        // Offline constant — no network resolve at studio init.
        const defaultModel = LOOKIE_DEFAULT_MODEL;

        // Create the Lookie studio with all the original properties
        const studioData: Omit<Studio, 'id' | 'created_at' | 'updated_at'> = {
          type: 'local',
          name: 'Lookie',
          description:
            'Real-time video analysis assistant that provides concise descriptions of your camera feed.',
          systemPrompt:
            'You are Lookie, an AI assistant giving real-time, concise descriptions of a video feed. Use few words. If unsure, say so clearly.',
          isSystemPromptChanged: false,
          useAIPrompt: false,
          defaultModel: defaultModel, // Set the default model so users know what to download
          parameters: {
            captureInterval: '3000', // 3 seconds (original value) - stored as string for text input
          },
          parameterSchema: [
            {
              key: 'captureInterval',
              type: 'text',
              label: 'Capture Interval (ms)',
              required: false,
            },
          ],
          capabilities: {video: true},
          color: ['#9E204F', '#F6E1EA'], // Original Lookie colors
          source: 'local',
        };

        await this.addStudio(studioData);
      } else {
        console.log('Lookie studio already exists, skipping creation');
      }
      await AsyncStorage.setItem(LOOKIE_SEEDED_KEY, 'true');
    } catch (error) {
      console.error('Error initializing Lookie studio:', error);
    }
  }

  /**
   * Seed the default "Pip" recommended studio once. After the first launch that
   * records the seed, deletions and renames are preserved; on that launch a
   * missing Pip is created (installs that predate the key included).
   *
   * Idempotent: a re-entry never overwrites an existing Pip record, so a
   * `defaultModel` bound from a prior session (e.g. by the onboarding
   * recommended-studio picker) survives subsequent app starts.
   */
  private async initializePipStudio(): Promise<void> {
    try {
      if ((await AsyncStorage.getItem(PIP_SEEDED_KEY)) === 'true') {
        return;
      }

      const existing = this.studios.find(p => p.name === 'Pip');
      if (existing) {
        await AsyncStorage.setItem(PIP_SEEDED_KEY, 'true');
        return;
      }

      const studioData: Omit<Studio, 'id' | 'created_at' | 'updated_at'> = {
        type: 'local',
        name: 'Pip',
        description:
          'A friendly general-purpose agent that runs entirely on your phone.',
        systemPrompt:
          'You are Pip, a friendly and helpful assistant who runs locally on the user’s phone. Keep replies concise and warm.',
        isSystemPromptChanged: false,
        useAIPrompt: false,
        defaultModel: undefined,
        parameters: {},
        parameterSchema: [],
        capabilities: {},
        color: ['#0E0D0C', '#FAFAFA'],
        source: 'local',
      };

      await this.addStudio(studioData);
      await AsyncStorage.setItem(PIP_SEEDED_KEY, 'true');
    } catch (error) {
      console.error('Error initializing Pip studio:', error);
    }
  }

  /**
   * Seed the built-in "SOL" companion once, with the same rules as Pip:
   * deletions and edits made by the user are preserved.
   */
  private async initializeSolStudio(): Promise<void> {
    try {
      if ((await AsyncStorage.getItem(SOL_SEEDED_KEY)) === 'true') {
        return;
      }
      if (!this.studios.some(p => p.name === 'SOL')) {
        await this.addStudio({...SOL_STUDIO});
      }
      await AsyncStorage.setItem(SOL_SEEDED_KEY, 'true');
    } catch (error) {
      console.error('Error initializing SOL studio:', error);
    }
  }

  /** Move an unedited built-in from its earlier default prompt to the new one. */
  private async upgradeBuiltinPrompt({
    name,
    systemPrompt,
  }: Pick<Studio, 'name' | 'systemPrompt'>): Promise<void> {
    const outdated = this.studios.filter(
      p =>
        p.name === name &&
        hashPrompt(p.systemPrompt ?? '') === PREVIOUS_PROMPT_HASHES[name],
    );
    for (const studio of outdated) {
      try {
        await this.updateStudio(studio.id, {systemPrompt});
      } catch (error) {
        console.error(`Error upgrading ${name} prompt:`, error);
      }
    }
  }

  /** Seed Vidya once. Existing user edits/deletions are preserved after seeding. */
  private async initializeVidyaStudio(): Promise<void> {
    try {
      if ((await AsyncStorage.getItem(VIDYA_SEEDED_KEY)) === 'true') {
        return;
      }
      if (!this.studios.some(p => p.name.toLowerCase() === 'vidya')) {
        await this.addStudio({...VIDYA_STUDIO});
      }
      await AsyncStorage.setItem(VIDYA_SEEDED_KEY, 'true');
    } catch (error) {
      console.error('Error initializing Vidya studio:', error);
    }
  }
}

export const studioStore = new StudioStore();

// Export types for external use
export type {Studio} from '../types/studio';
export type {LegacyStudioData} from '../utils/studio-migration';
