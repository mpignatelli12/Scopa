import Foundation
import Observation

/// A scripted mini-round against "Nonna" that teaches the rules by doing:
/// matching, adding up, a scopa, and how a round is scored.
///
///     Table: 5 Coppe, 2 Denari, 3 Spade, 9 Bastoni
///     You:   5 Spade, 4 Bastoni, 2 Coppe
///     Nonna: 1 Denari, 9 Denari, 8 Spade
@MainActor
@Observable
final class TutorialGame: GameSession {
    private struct Step {
        var seat: Int
        var cardId: String
        var captureIds: [String]
        var text: String
    }

    private static let steps = [
        Step(seat: 0, cardId: "swords-5", captureIds: ["cups-5"],
             text: "Welcome! Your cards are at the bottom. Tap your glowing 5 — it matches the 5 on the table, so you take it. (2 + 3 also make 5, but a match always comes first.)"),
        Step(seat: 1, cardId: "coins-1", captureIds: [],
             text: "Nonna's turn. Her 1 can't take anything, so it stays on the table."),
        Step(seat: 0, cardId: "clubs-4", captureIds: ["swords-3", "coins-1"],
             text: "There's no 4 on the table — but 3 + 1 adds up to 4! Tap your 4 to take both cards at once."),
        Step(seat: 1, cardId: "coins-9", captureIds: ["clubs-9"],
             text: "Nonna matches the 9 with her own 9."),
        Step(seat: 0, cardId: "cups-2", captureIds: ["coins-2"],
             text: "Only the 2 is left. Take it with your 2 — sweeping the whole table is a Scopa, worth a bonus point!"),
        Step(seat: 1, cardId: "swords-8", captureIds: [],
             text: "Nonna plays her last card onto the empty table."),
    ]
    private static let endText = "That's the end of the round! Cards left on the table go to whoever captured last — you. Now let's count the points…"
    private static let wrongText = "Not quite — follow the glowing cards. Tap the highlighted card in your hand, then take the cards shown."

    private(set) var state: GameState
    private(set) var staged: StagedPlay?
    private(set) var message: String?
    private(set) var scopa: ScopaMoment?
    private var step = 0
    private var wrong = false
    private let onFinish: () -> Void
    @ObservationIgnored private var nonnaTask: Task<Void, Never>?

    let mySeat = 0
    let nextRoundLabel: String? = "Finish tutorial"
    var view: PlayerView { state.view(for: 0) }

    var coach: Coach? {
        if state.phase != .playing { return Coach(text: Self.endText, highlightIDs: []) }
        guard Self.steps.indices.contains(step) else { return nil }
        let current = Self.steps[step]
        return Coach(
            text: wrong && current.seat == 0 ? Self.wrongText : current.text,
            highlightIDs: current.seat == 0 ? Set([current.cardId] + current.captureIds) : []
        )
    }

    init(playerName: String, onFinish: @escaping () -> Void) {
        self.onFinish = onFinish
        let name = playerName.trimmingCharacters(in: .whitespaces)
        var state = GameState.newGame(
            players: [PlayerInfo(id: "you", name: name.isEmpty ? "You" : name), PlayerInfo(id: "nonna", name: "Nonna")],
            seed: 1,
            dealer: 1
        )
        func cards(_ ids: String) -> [Card] { ids.split(separator: " ").compactMap { Card(id: String($0)) } }
        state.table = cards("cups-5 coins-2 swords-3 clubs-9")
        state.players[0].hand = cards("swords-5 clubs-4 cups-2")
        state.players[1].hand = cards("coins-1 coins-9 swords-8")
        state.deck = []
        state.currentPlayer = 0
        self.state = state
    }

    func play(cardId: String, captureIds: [String]) {
        guard Self.steps.indices.contains(step) else { return }
        let current = Self.steps[step]
        if current.seat == 0, cardId == current.cardId, Set(captureIds) == Set(current.captureIds) {
            wrong = false
            commit(seat: 0, cardId: cardId, captureIds: captureIds)
        } else {
            wrong = true
        }
    }

    func nextRound() {
        onFinish()
    }

    func stop() {
        nonnaTask?.cancel()
    }

    private func commit(seat: Int, cardId: String, captureIds: [String]) {
        guard case .success(let result) = state.applying(.play(seat: seat, cardId: cardId, captureIds: captureIds)) else { return }
        state = result.state
        step += 1
        for event in result.events {
            guard case .played(let play) = event else { continue }
            message = view.describe(play, mySeat: 0)
            if play.scopa { scopa = ScopaMoment(seat: play.seat) }
        }
        scheduleNonna()
    }

    /// Nonna's scripted turns: pause, show her card, then play it.
    private func scheduleNonna() {
        guard Self.steps.indices.contains(step), Self.steps[step].seat == 1 else { return }
        let current = Self.steps[step]
        nonnaTask = Task { [weak self] in
            do {
                try await Task.sleep(for: .milliseconds(1100))
                guard let self, let card = self.state.players[1].hand.first(where: { $0.id == current.cardId }) else { return }
                self.staged = StagedPlay(seat: 1, card: card, captureIds: current.captureIds)
                try await Task.sleep(for: .milliseconds(1500))
                self.staged = nil
                self.commit(seat: 1, cardId: current.cardId, captureIds: current.captureIds)
            } catch {
                // Cancelled: the player left the tutorial.
            }
        }
    }
}
