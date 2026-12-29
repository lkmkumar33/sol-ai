import React, {
  useContext,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useState,
} from 'react';
import {View, type TextInputInstance} from 'react-native';

import {z} from 'zod';
import {observer} from 'mobx-react-lite';
import {Button} from 'react-native-paper';
import {zodResolver} from '@hookform/resolvers/zod';
import {useForm, FormProvider, Controller} from 'react-hook-form';

import {useTheme} from '../../hooks';

import {createStyles} from './styles';
import {FormField} from './FormField';
import type {StudioFormData} from './types';
import {ColorSection} from './ColorSection';
import {TalentSection} from './TalentSection';
import {ModelSelector} from './ModelSelector';
import {GreetingSection} from './GreetingSection';
import {SectionDivider} from './SectionDivider';
import {ModelNotAvailable} from './ModelNotAvailable';
import {SystemPromptSection} from './SystemPromptSection';
import {DynamicParameterForm} from '../DynamicParameters';
import {StudioGenerationSettingsSheet} from '../StudioGenerationSettingsSheet';

import {studioStore} from '../../store';

import type {Studio, TalentRef} from '../../types/studio';

import {L10nContext} from '../../utils';

import {Sheet} from '..';

interface StudioSheetProps {
  isVisible: boolean;
  onClose: () => void;
  studio: Partial<Studio>; // Single prop for both create and edit scenarios
}

const INITIAL_STATE: StudioFormData = {
  name: '',
  description: '',
  defaultModel: undefined,
  useAIPrompt: false,
  systemPrompt: '',
  originalSystemPrompt: '',
  isSystemPromptChanged: false,
  color: undefined,
  promptGenerationModel: undefined,
  generatingPrompt: '',
  completionSettings: undefined,
  talents: [],
  greetingText: '',
  suggestedPrompts: [],
};

export const StudioSheet: React.FC<StudioSheetProps> = observer(
  ({isVisible, onClose, studio}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const l10n = useContext(L10nContext);

    // Internal state for generation settings sheet
    const [showGenerationSettings, setShowGenerationSettings] = useState(false);
    const [currentCompletionSettings, setCurrentCompletionSettings] = useState<
      Record<string, any> | undefined
    >(studio.completionSettings);

    // Handlers for generation settings
    const handleOpenGenerationSettings = useCallback(() => {
      setShowGenerationSettings(true);
    }, []);

    const handleCloseGenerationSettings = useCallback(() => {
      setShowGenerationSettings(false);
    }, []);

    // Determine if we're editing an existing studio or creating a new one
    const isEditing = !!studio.id;

    // Use the parameter schema from the studio object
    const activeSchema = useMemo(() => {
      return studio.parameterSchema || [];
    }, [studio.parameterSchema]);

    // Create dynamic validation schema
    const validationSchema = useMemo(() => {
      const baseSchema = z.object({
        name: z
          .string()
          .min(1, l10n.components.studioSheet.validation.nameRequired),
        description: z.string().nullable().optional(),
        defaultModel: z.any().optional(),
        useAIPrompt: z.boolean(),
        systemPrompt: z.string(),
        originalSystemPrompt: z.string().nullable().optional(),
        isSystemPromptChanged: z.boolean(),
        color: z.tuple([z.string(), z.string()]).optional(),
        promptGenerationModel: z.any().optional(),
        generatingPrompt: z.string().nullable().optional(),
        completionSettings: z.record(z.string(), z.any()).optional(),
        talents: z.array(z.string()).optional(),
        greetingText: z.string().optional(),
        suggestedPrompts: z.array(z.string()).optional(),
      });

      // Add dynamic parameter validation
      const dynamicFields: Record<string, z.ZodTypeAny> = {};
      activeSchema.forEach(param => {
        if (param.required) {
          dynamicFields[param.key] = z
            .string()
            .min(1, `${param.label} is required`);
        } else {
          dynamicFields[param.key] = z.string().optional();
        }
      });

      return baseSchema.extend(dynamicFields);
    }, [activeSchema, l10n]);

    // This is used for "Enter" on an text field to focus the next one
    const inputRefs = useRef<{[key: string]: TextInputInstance | null}>({});
    const [isSaving, setIsSaving] = useState(false);

    // Manages values, errors, touches & makes Zod the source of truth for validation.
    const methods = useForm<StudioFormData>({
      resolver: zodResolver(validationSchema) as any,
      defaultValues: INITIAL_STATE,
    });

    // Watch the current defaultModel value to update ModelNotAvailable component
    const currentDefaultModel = methods.watch('defaultModel');

    // Handler for updating completion settings
    const handleUpdateCompletionSettings = useCallback(
      (settings: Record<string, any> | undefined) => {
        // Update both the form and our local state
        methods.setValue('completionSettings', settings);
        setCurrentCompletionSettings(settings);
      },
      [methods],
    );

    // Initialize form with studio data
    useEffect(() => {
      const formData: StudioFormData = {
        name: studio.name || '',
        description: studio.description || '',
        defaultModel: studio.defaultModel,
        useAIPrompt: studio.useAIPrompt || false,
        systemPrompt: studio.systemPrompt || '',
        originalSystemPrompt: studio.originalSystemPrompt || '',
        isSystemPromptChanged: studio.isSystemPromptChanged || false,
        color: studio.color,
        promptGenerationModel: studio.promptGenerationModel,
        generatingPrompt: studio.generatingPrompt || '',
        completionSettings: studio.completionSettings,
        talents: studio.pact?.talents?.map(t => t.name) ?? [],
        greetingText: studio.greeting?.text ?? '',
        suggestedPrompts: studio.greeting?.suggestedPrompts ?? [],
        ...studio.parameters, // Spread dynamic parameters
      };
      setCurrentCompletionSettings(studio.completionSettings);
      methods.reset(formData);
    }, [studio, methods]);

    const resetForm = useCallback(() => {
      const formData: StudioFormData = {
        name: studio.name || '',
        description: studio.description || '',
        defaultModel: studio.defaultModel,
        useAIPrompt: studio.useAIPrompt || false,
        systemPrompt: studio.systemPrompt || '',
        originalSystemPrompt: studio.originalSystemPrompt || '',
        isSystemPromptChanged: studio.isSystemPromptChanged || false,
        color: studio.color,
        promptGenerationModel: studio.promptGenerationModel,
        generatingPrompt: studio.generatingPrompt || '',
        completionSettings: studio.completionSettings,
        talents: studio.pact?.talents?.map(t => t.name) ?? [],
        greetingText: studio.greeting?.text ?? '',
        suggestedPrompts: studio.greeting?.suggestedPrompts ?? [],
        ...studio.parameters, // Spread dynamic parameters
      };
      methods.reset(formData);
    }, [studio, methods]);

    useEffect(() => {
      resetForm();
    }, [resetForm]);

    const handleClose = () => {
      resetForm();
      onClose();
    };

    // Validation for dynamic parameters
    const validateDynamicFields = async () => {
      const parameterKeys = activeSchema.map(param => param.key);
      const result = await methods.trigger(parameterKeys);

      const formState = methods.getValues();
      if (formState.useAIPrompt) {
        if (!formState.generatingPrompt) {
          methods.setError('generatingPrompt', {
            message:
              l10n.components.studioSheet.validation.generatingPromptRequired,
          });
        }
        if (!formState.promptGenerationModel) {
          methods.setError('promptGenerationModel', {
            message: l10n.components.studioSheet.validation.promptModelRequired,
          });
        }
        return Boolean(
          formState.generatingPrompt &&
            formState.promptGenerationModel &&
            result,
        );
      }
      return result;
    };

    const onSubmit = async (data: StudioFormData) => {
      if (isSaving) {
        return; // Prevent double submission
      }

      setIsSaving(true);
      try {
        // Extract dynamic parameters from form data
        const parameters: Record<string, any> = {};
        activeSchema.forEach(param => {
          parameters[param.key] = data[param.key];
        });

        // For templated studios, systemPrompt should always contain the template (with placeholders)
        // The rendered prompt is generated on-demand, not stored
        const systemPrompt = data.systemPrompt;
        const originalSystemPrompt = data.originalSystemPrompt;

        // Build pact from selected talents
        // Always pass pact explicitly — using `undefined` would skip the
        // update in StudioRepository (it checks `if (updates.pact !== undefined)`)
        const selectedTalents = data.talents ?? [];
        const pact =
          selectedTalents.length > 0
            ? {
                talents: selectedTalents.map(name => ({
                  name,
                  necessity: 'required' as const,
                })),
              }
            : {talents: [] as TalentRef[]};

        // Empty-object sentinel clears stale greeting via StudioRepository's
        // `!== undefined` update gate. Greeting text is not trimmed (raw
        // length matches the wire-side text predicate); prompts are trimmed
        // + de-empted here as an editor-side UX cleanup.
        const greetingText = data.greetingText ?? '';
        const cleanedPrompts = (data.suggestedPrompts ?? [])
          .map(p => p.trim())
          .filter(p => p.length > 0);
        const hasGreeting =
          greetingText.length > 0 || cleanedPrompts.length > 0;
        const greeting: Studio['greeting'] = hasGreeting
          ? cleanedPrompts.length > 0
            ? {text: greetingText, suggestedPrompts: cleanedPrompts}
            : {text: greetingText}
          : {text: '', suggestedPrompts: []};

        // Create studio data
        // For updates, if we don't set values, it will preserve the original studio's values
        const studioData: Partial<Studio> = {
          type: studio.type || 'local',
          name: data.name,
          description: data.description,
          defaultModel: data.defaultModel,
          useAIPrompt: data.useAIPrompt,
          systemPrompt,
          originalSystemPrompt,
          isSystemPromptChanged: data.isSystemPromptChanged,
          color: data.color,
          promptGenerationModel: data.promptGenerationModel,
          generatingPrompt: data.generatingPrompt,
          parameters,
          parameterSchema: activeSchema,
          source: studio.source || 'local',
          capabilities: studio.capabilities || {},
          // Include (local) completion settings if they exist
          completionSettings: data.completionSettings,
          pact,
          greeting,
        };

        if (isEditing) {
          // Update existing studio
          await studioStore.updateStudio(studio.id!, studioData);
        } else {
          // Create new studio
          await studioStore.createStudio(studioData as Omit<Studio, 'id'>);
        }

        handleClose();
      } catch (error) {
        console.error('Error saving studio:', error);
        // TODO: Show error message to user
        // For now, we'll just log the error and not close the sheet
        // so the user can try again
      } finally {
        setIsSaving(false);
      }
    };

    // Determine sheet title - simple and clear
    const getSheetTitle = () => {
      if (isEditing) {
        return l10n.components.studioSheet.title.edit;
      }

      // For new studios, check capabilities for specific types
      if (studio.capabilities?.video) {
        return l10n.components.studioSheet.title.newVideoStudio;
      }

      // Default to "New Studio" for all other types (assistant, roleplay, etc.)
      return l10n.components.studioSheet.title.newStudio;
    };

    // Determine if we should show parameters section
    const showParametersSection = activeSchema.length > 0;

    return (
      <>
        <Sheet
          title={getSheetTitle()}
          isVisible={isVisible}
          displayFullHeight
          onClose={handleClose}>
          <FormProvider {...methods}>
            <Sheet.ScrollView
              contentContainerStyle={styles.scrollviewContainer}>
              <View style={styles.form}>
                <FormField
                  ref={ref => {
                    inputRefs.current.name = ref;
                  }}
                  name="name"
                  label={
                    l10n.components.assistantStudioSheet?.studioName ||
                    'Agent Name'
                  }
                  placeholder={
                    l10n.components.assistantStudioSheet
                      ?.studioNamePlaceholder || 'Enter agent name'
                  }
                  required
                  onSubmitEditing={() => inputRefs.current.description?.focus()}
                />

                <FormField
                  ref={ref => {
                    inputRefs.current.description = ref;
                  }}
                  name="description"
                  label={l10n.components.studioSheet.description}
                  placeholder={
                    l10n.components.studioSheet.descriptionPlaceholder
                  }
                  multiline
                  onSubmitEditing={() =>
                    inputRefs.current.defaultModel?.focus()
                  }
                />

                <Controller
                  name="defaultModel"
                  control={methods.control}
                  render={({field: {onChange, value}, fieldState: {error}}) => (
                    <ModelSelector
                      value={value}
                      onChange={onChange}
                      label={
                        l10n.components.assistantStudioSheet?.defaultModel ||
                        'Default Model'
                      }
                      placeholder={
                        l10n.components.assistantStudioSheet
                          ?.defaultModelPlaceholder || 'Select model'
                      }
                      error={!!error}
                      helperText={error?.message}
                      testID="studio-default-model-selector"
                    />
                  )}
                />

                <ModelNotAvailable
                  model={studio.defaultModel}
                  currentlySelectedModel={currentDefaultModel}
                  closeSheet={handleClose}
                />

                {showParametersSection && (
                  <>
                    <SectionDivider
                      label={l10n.components.studioSheet.parameters}
                    />
                    <DynamicParameterForm schema={activeSchema} />
                  </>
                )}

                <SystemPromptSection
                  isVisible={isVisible}
                  validateFields={validateDynamicFields}
                  closeSheet={handleClose}
                  parameterSchema={activeSchema}
                />

                <GreetingSection />

                <ColorSection />

                <TalentSection />

                {/* Generation Settings Section - only for existing local studios */}
                {studio.id && (
                  <>
                    <SectionDivider
                      label={l10n.components.studioSheet.generationSettings}
                    />
                    <View style={styles.generationSettingsSection}>
                      <Button
                        mode="outlined"
                        onPress={handleOpenGenerationSettings}
                        style={styles.generationSettingsButton}>
                        {
                          l10n.components.studioSheet
                            .configureGenerationSettings
                        }
                      </Button>
                    </View>
                  </>
                )}
              </View>
            </Sheet.ScrollView>

            <Sheet.Actions>
              <View style={styles.actions}>
                <Button
                  style={styles.actionBtn}
                  mode="text"
                  onPress={handleClose}>
                  {l10n.common?.cancel || 'Cancel'}
                </Button>
                <Button
                  style={styles.actionBtn}
                  mode="contained"
                  loading={isSaving}
                  disabled={isSaving}
                  onPress={() => methods.handleSubmit(onSubmit)()}
                  testID="submit-button">
                  {isEditing
                    ? l10n.common.save
                    : l10n.components.assistantStudioSheet.create}
                </Button>
              </View>
            </Sheet.Actions>
          </FormProvider>
        </Sheet>

        {/* Generation Settings Sheet */}
        <StudioGenerationSettingsSheet
          isVisible={showGenerationSettings}
          onClose={handleCloseGenerationSettings}
          studioName={studio.name || 'Agent'}
          completionSettings={currentCompletionSettings}
          onUpdateSettings={handleUpdateCompletionSettings}
        />
      </>
    );
  },
);
