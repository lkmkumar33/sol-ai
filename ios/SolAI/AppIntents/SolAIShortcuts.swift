//
//  SolAIShortcuts.swift
//  SolAI
//
//  App Shortcuts provider for SolAI
//

import Foundation
import AppIntents

@available(iOS 16.0, *)
struct SolAIShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AskStudioIntent(),
            phrases: [
                "Ask \(.applicationName)",
                "Ask my \(.applicationName) agent",
                "Question for \(.applicationName)",
            ],
            shortTitle: "Ask Agent",
            systemImageName: "message.fill"
        )
        
        AppShortcut(
            intent: OpenStudioChatIntent(),
            phrases: [
                "Open \(.applicationName) chat",
                "Chat with my agent in \(.applicationName)",
                "Start \(.applicationName) conversation",
            ],
            shortTitle: "Open Chat",
            systemImageName: "bubble.left.and.bubble.right.fill"
        )
    }
}

