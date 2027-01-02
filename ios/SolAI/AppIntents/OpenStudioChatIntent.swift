//
//  OpenStudioChatIntent.swift
//  SolAI
//
//  App Intent for opening a Studio's chat screen
//

import Foundation
import AppIntents

@available(iOS 16.0, *)
struct OpenStudioChatIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Agent Chat"
    static var description = IntentDescription("Open SolAI and start chatting with a specific Agent")
    
    static var openAppWhenRun: Bool = true // Open the app
    
    @Parameter(title: "Agent", description: "The Agent to chat with")
    var studio: StudioEntity
    
    @Parameter(title: "Message", description: "Optional message to prefill", default: nil)
    var message: String?
    
    static var parameterSummary: some ParameterSummary {
        Summary("Open chat with \(\.$studio)") {
            \.$message
        }
    }
    
    @MainActor
    func perform() async throws -> some IntentResult {
        // Build deep link URL
        var urlComponents = URLComponents()
        urlComponents.scheme = "solai"
        urlComponents.host = "chat"
        
        var queryItems: [URLQueryItem] = [
            URLQueryItem(name: "studioId", value: studio.id),
            URLQueryItem(name: "studioName", value: studio.name)
        ]
        
        if let message = message, !message.isEmpty {
            queryItems.append(URLQueryItem(name: "message", value: message))
        }
        
        urlComponents.queryItems = queryItems
        
        guard let url = urlComponents.url else {
            throw OpenStudioChatError.invalidURL
        }
        
        // Open the URL
        await UIApplication.shared.open(url)
        
        return .result()
    }
}

// MARK: - Errors

enum OpenStudioChatError: Error, LocalizedError {
    case invalidURL
    
    var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "Failed to create deep link URL"
        }
    }
}

