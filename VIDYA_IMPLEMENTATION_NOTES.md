# Vidya Studio implementation

## What changed
- Added `src/store/vidyaStudio.ts` with Vidya's dedicated English-teacher system prompt, greeting, suggested prompts, colour and audio capability declaration.
- Updated `src/store/StudioStore.ts` to seed Vidya as an independent built-in Studio after SOL initializes.
- Vidya uses the existing Studio persistence, chat routing, prompt resolver and voice conversation infrastructure.
- SOL and Vidya share conversation, honesty and safety rules (`companionCore.ts`); identity and role stay separate.
- Both prompts are compact; unedited earlier defaults are upgraded on launch, user edits are kept.

## Seeding behaviour
Vidya is created once using `StudioStore.builtin.Vidya.seeded`. If a Vidya Studio already exists on first migration, it is recognised rather than duplicated. After the seed flag is set, user edits or deletion are preserved, matching the existing built-in SOL/Pip seeding convention.

## Capability boundaries
The `audio: true` capability is descriptive metadata; it does not itself add a pronunciation-scoring engine. Existing voice/transcription can support spoken conversation and transcript-based language correction. A transcript alone cannot verify phoneme accuracy, word stress, intonation or accent. Reliable pronunciation assessment still requires an audio-analysis implementation and supported model/service. Persistent learner analytics also require a dedicated data model/storage layer; Vidya's prompt does not claim these features exist.

## Validation
Source-level changes were reviewed. Automated TypeScript validation was not run because `node_modules` is not present in the supplied project environment. Run `yarn install` followed by `yarn typecheck` and `yarn lint` in the project before building.
