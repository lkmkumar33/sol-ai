//
//  AskStudioIntent.swift
//  SolAI
//
//  App Intent for asking a Studio a question via Siri
//

import Foundation
import AppIntents

@available(iOS 16.0, *)
struct AskStudioIntent: AppIntent {
    static var title: LocalizedStringResource = "Ask Agent"
    static var description = IntentDescription("Ask a question to a specific Agent and get an AI response")
    
    static var openAppWhenRun: Bool = false // Run in background
    
    @Parameter(title: "Agent", description: "The Agent to ask")
    var studio: StudioEntity
    
    @Parameter(title: "Message", description: "Your question or message")
    var message: String
    
    static var parameterSummary: some ParameterSummary {
        Summary("Ask \(\.$studio) \(\.$message)")
    }
    
    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        // Validate inputs
        guard !message.isEmpty else {
            print("[AskStudioIntent] Error: Empty message")
            throw AskStudioError.emptyMessage
        }

        // We MUST have a model path from the studio
        guard let studioModelPath = studio.defaultModelPath else {
            print("[AskStudioIntent] Error: Agent has no default model")
            throw AskStudioError.noModelAvailable
        }

        // Verify the file exists
        let fileManager = FileManager.default
        guard fileManager.fileExists(atPath: studioModelPath) else {
            print("[AskStudioIntent] Error: Model file not found at path")
            throw AskStudioError.noModelAvailable
        }

        // Initialize inference engine
        let inferenceEngine = LlamaInferenceEngine.shared

        do {
            // Load model if not already loaded
            try await inferenceEngine.loadModel(at: studioModelPath)

            // Try to load cached session
            var finalSystemPrompt = studio.systemPrompt
            if let params = studio.parameters, !params.isEmpty {
                finalSystemPrompt = MustacheRenderer.render(template: studio.systemPrompt, parameters: params)
                print("[LlamaInferenceEngine] Rendered system prompt: \(finalSystemPrompt)")
            }

            // Use model ID for cache validation
            // Fallback to model path if ID is not available (shouldn't happen though )
            let modelId = studio.defaultModelId ?? studioModelPath

            _ = await inferenceEngine.loadSessionCache(
                studioId: studio.id,
                modelId: modelId,
                systemPrompt: finalSystemPrompt
            )

            let response = try await inferenceEngine.runInference(
                systemPrompt: finalSystemPrompt,
                userMessage: message,
                completionSettings: studio.completionSettings,
                parameters: studio.parameters
            )

            print("[AskStudioIntent] Inference completed. Response length: \(response.count) chars")

            // Schedule model release after a short delay to save memory
            Task {
                try? await Task.sleep(nanoseconds: 30_000_000_000) // 30 seconds
                print("[AskStudioIntent] Releasing model after delay")
                await inferenceEngine.releaseModel()
            }

            // Return with dialog so Siri can speak it
            return .result(
                value: response,
                dialog: IntentDialog(stringLiteral: response)
            )

        } catch {
            print("[AskStudioIntent] Error during inference: \(error.localizedDescription)")
            throw AskStudioError.inferenceFailed(error.localizedDescription)
        }
    }
}

// MARK: - Errors

enum AskStudioError: Error, LocalizedError {
    case emptyMessage
    case noModelAvailable
    case inferenceFailed(String)
    
    var errorDescription: String? {
        switch self {
        case .emptyMessage:
            return "Please provide a message to send to the Agent"
        case .noModelAvailable:
            return "No AI model is available. Please download a model in the SolAI app first."
        case .inferenceFailed(let details):
            return "Failed to generate response: \(details)"
        }
    }
}

