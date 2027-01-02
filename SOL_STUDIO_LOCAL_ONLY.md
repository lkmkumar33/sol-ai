# Sol Studio — local-only architecture

Sol Studio replaces the former remote creator marketplace inside Sol AI.

- The navigation route and screen are named `Sol Studio` / `SolStudioScreen`.
- Creating, editing, searching, deleting, and launching AI assistants, roleplay characters, and video agents use the local `StudioStore`, `StudioRepository`, and WatermelonDB `local_studios` table.
- Existing local creations are retained. The database migration removes obsolete remote-cache tables without deleting local creation records.
- Import and export remain file-based and local. There is no online community feed, remote creator profile, publishing endpoint, account login, cross-device sync, or remote marketplace.
- Supabase, remote creator APIs, creator purchase services, and native billing/sign-in packages have been removed from the app dependencies and build configuration.

The optional TTS engine configuration still points at three Hugging Face model-artifact repositories whose repository owner string contains `palshub`. These are model-file download locations only; they are not Studio APIs, account services, marketplace endpoints, or synchronization services. They were retained so the optional Kitten/Kokoro/Phonon voice engines are not broken by this cleanup.
