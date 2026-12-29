# Sol offline semantic RAG and document import

## Document formats

The Knowledge panel imports selectable-text PDF, DOCX, TXT, Markdown, JSON and CSV files. PDF and DOCX extraction happens locally on the device. Scanned/image-only PDFs are not OCR'd; they must first be converted to searchable PDFs or text.

## Enable vector semantic retrieval

Vector retrieval uses `onnxruntime-react-native` and runs on the CPU, entirely on-device. It requires a sentence-embedding ONNX export and the matching Hugging Face `tokenizer.json` with a WordPiece vocabulary. In Settings → Sol Intelligence → Set up semantic model, select the `.onnx` file, then the matching `tokenizer.json`. The app copies both into its private documents directory and indexes active knowledge records.

The current tokenizer implementation supports WordPiece tokenizers with a `model.vocab` or top-level `vocab` object, special tokens `[CLS]`, `[SEP]`, `[PAD]`, `[UNK]`, and model inputs named `input_ids`, `attention_mask`, and optionally `token_type_ids`. The ONNX model should accept int64 inputs with shape `[1, 256]` and return either pooled sentence embeddings `[1, hidden_size]` or token embeddings `[1, sequence, hidden_size]`. Token embeddings are mean-pooled using the attention mask and L2-normalized. Other tokenizer/model layouts require an adapter and are rejected or may fail setup.

After installation, newly imported or saved knowledge is embedded automatically. Existing active knowledge is reindexed during model setup. Similarity uses cosine similarity. If no compatible model is installed or inference fails, the app falls back to lexical retrieval; it does not pretend keyword matching is semantic RAG.

## Android validation

A real Android device/emulator is required to validate native ONNX execution, PDF.js compatibility, DOCX extraction, memory use, and model performance. Automated source tests or TypeScript checks are not a substitute for device validation. Recommended smoke test: import a text PDF and DOCX, install the embedding model, ask paraphrased questions whose wording differs from the source, restart the app, and verify retrieved passages remain available offline.

## Build and test on Android

1. Install dependencies with `yarn install` (the source manifest now includes `fflate` and `pdfjs-dist`; refresh the Yarn lockfile during installation).
2. Build with `yarn build:android`.
3. Install the generated `android/app/build/outputs/apk/prod/debug/app-prod-debug.apk` on a physical device.
4. Confirm imports, app restart persistence, vector retrieval and offline operation as described above.

This source package has not been device-validated in this environment: Android Debug Bridge is unavailable, and the Gradle wrapper could not download Gradle because network access is blocked. No successful APK build is claimed.
