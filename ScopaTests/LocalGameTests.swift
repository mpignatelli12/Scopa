import Foundation
import Testing
@testable import Scopa

@MainActor
@Suite("Game against the computer")
struct LocalGameTests {
    @Test func computerAnswersYourMove() async throws {
        LocalGame.clearSaved()
        let game = LocalGame(settings: LocalGame.Settings(playerCount: 2, difficulty: .normal))
        // Seat 0 (you) plays first.
        #expect(game.view.currentPlayer == 0)
        let move = try #require(game.view.suggestedMove())
        game.play(cardId: move.cardId, captureIds: move.captureIds)
        #expect(game.view.currentPlayer == 1)
        #expect(game.message?.hasPrefix("You played") == true)

        // The computer thinks, shows its card (staged), then plays it.
        var sawStaged = false
        let deadline = Date().addingTimeInterval(5)
        while game.view.currentPlayer != 0, Date() < deadline {
            if game.staged != nil { sawStaged = true }
            try await Task.sleep(for: .milliseconds(20))
        }
        #expect(sawStaged)
        #expect(game.view.currentPlayer == 0)
        #expect(game.message?.hasPrefix("Giulia played") == true)
        game.stop()
    }

    @Test func savesAndRestores() throws {
        LocalGame.clearSaved()
        let game = LocalGame(settings: LocalGame.Settings(playerCount: 3, targetScore: 21))
        game.stop()
        #expect(LocalGame.hasSavedGame)
        let restored = try #require(LocalGame.loadSaved())
        restored.stop()
        #expect(restored.state == game.state)
        #expect(restored.settings.targetScore == 21)
        LocalGame.clearSaved()
    }
}
