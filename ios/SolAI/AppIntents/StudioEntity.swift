//
//  StudioEntity.swift
//  SolAI
//
//  App Intents entity representing a Studio for Siri and Shortcuts
//

import Foundation
import AppIntents

/// Represents a Studio entity for use in App Intents
@available(iOS 16.0, *)
struct StudioEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Agent"
    
    static var defaultQuery = StudioEntityQuery()
    
    var id: String
    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)")
    }
    
    // Studio properties
    var name: String
    var systemPrompt: String
    var defaultModelPath: String? // Path to the downloaded model file
    var defaultModelId: String? // Model ID for cache validation
    var completionSettings: [String: Any]?
    var parameters: [String: Any]? // Template parameter values
    var parameterSchema: [[String: Any]]? // Template parameter schema

    init(id: String, name: String, systemPrompt: String, defaultModelPath: String? = nil, defaultModelId: String? = nil, completionSettings: [String: Any]? = nil, parameters: [String: Any]? = nil, parameterSchema: [[String: Any]]? = nil) {
        self.id = id
        self.name = name
        self.systemPrompt = systemPrompt
        self.defaultModelPath = defaultModelPath
        self.defaultModelId = defaultModelId
        self.completionSettings = completionSettings
        self.parameters = parameters
        self.parameterSchema = parameterSchema
    }
}

/// Query provider for Studio entities
@available(iOS 16.0, *)
struct StudioEntityQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [StudioEntity] {
        let allStudios = try await StudioDataProvider.shared.fetchAllStudios()
        return allStudios.filter { identifiers.contains($0.id) }
    }
    
    func suggestedEntities() async throws -> [StudioEntity] {
        // Return all available studios as suggestions
        return try await StudioDataProvider.shared.fetchAllStudios()
    }
}

/// String query for finding studios by name
@available(iOS 16.0, *)
extension StudioEntityQuery: EntityStringQuery {
    func entities(matching string: String) async throws -> [StudioEntity] {
        let allStudios = try await StudioDataProvider.shared.fetchAllStudios()
        
        if string.isEmpty {
            return allStudios
        }
        
        // Case-insensitive search
        return allStudios.filter { studio in
            studio.name.localizedCaseInsensitiveContains(string)
        }
    }
}

