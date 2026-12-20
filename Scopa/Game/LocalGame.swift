import Foundation
import Observation

/// A game against computer players, run entirely on this device (works offline).
@MainActor
@Observable
final class LocalGame: GameSession {
    struct Settings: Codable, Equatable {
        var playerCount = 2
        var difficulty: Difficulty = .normal
        var targetScore = 11
        var playerName = ""
    }

    static let humanSeat = 0
    private static let botNames = ["Giulia", "Marco", "Sofia"]
    private static let saveKey = "scopa.localGame.v1"

    /// Pause before a computer player decides, and how long its card is shown before it lands.
    private static let thinkTime = Duration.milliseconds(650)
    private static let stageTime = Duration.milliseconds(1000)

    let settings: Settings
    private(set) var state: GameState
    private(set) var staged: StagedPlay?
    private(set) var message: String?
    private(set) var scopa: ScopaMoment?
    @ObservationIgnored private var botTask: Task<Void, Never>?

    var mySeat: Int { Self.humanSeat }
    var view: PlayerView { state.view(for: Self.humanSeat) }

    init(settings: Settings, state: GameState? = nil) {
        self.settings = settings
        if let state {
            self.state = state
        } else {
            let name = settings.playerName.trimmingCharacters(in: .whitespaces)
            let players = [PlayerInfo(id: "you", name: name.isEmpty ? "You" : name)]
                + Self.botNames.prefix(settings.playerCount - 1).enumerated().map { PlayerInfo(id: "bot-\($0.offset)", name: $0.element) }
            self.state = .newGame(players: players, seed: randomSeed(), config: GameConfig(targetScore: settings.targetScore))
        }
        save()
        scheduleComputerTurn()
    }

    func play(cardId: String, captureIds: [String]) {
        commit(.play(seat: Self.humanSeat, cardId: cardId, captureIds: captureIds))
    }

    func nextRound() {
        message = nil
        commit(.nextRound)
    }

    /// Stops computer players (when leaving the game screen).
    func stop() {
        botTask?.cancel()
        botTask = nil
        staged = nil
    }

    private func commit(_ move: Move) {
        switch state.applying(move) {
        case .success(let result):
            state = result.state
            for event in result.events {
                guard case .played(let play) = event else { continue }
                message = view.describe(play, mySeat: mySeat)
                if play.scopa { scopa = ScopaMoment(seat: play.seat) }
            }
            save()
            scheduleComputerTurn()
        case .failure(let error):
            print("Rejected move \(move): \(error.rawValue)")
        }
    }

    /// Computer turns: think, show the card being played, then apply it.
    private func scheduleComputerTurn() {
        botTask?.cancel()
        guard state.phase == .playing, state.currentPlayer != Self.humanSeat else { return }
        let seat = state.currentPlayer
        botTask = Task { [weak self] in
            do {
                try await Task.sleep(for: Self.thinkTime)
                guard let self, let move = self.state.chooseAIMove(for: seat, difficulty: self.settings.difficulty),
                      let card = self.state.players[seat].hand.first(where: { $0.id == move.cardId })
                else { return }
                self.staged = StagedPlay(seat: seat, card: card, captureIds: move.captureIds)
                try await Task.sleep(for: Self.stageTime)
                self.staged = nil
                self.commit(move.move)
            } catch {
                // Cancelled: the player left the game.
            }
        }
    }

    // MARK: - Saving

    private struct Saved: Codable {
        var settings: Settings
        var state: GameState
    }

    /// Autosave so quitting the app doesn't lose the game.
    private func save() {
        if state.phase == .gameOver {
            Self.clearSaved()
        } else if let data = try? JSONEncoder().encode(Saved(settings: settings, state: state)) {
            UserDefaults.standard.set(data, forKey: Self.saveKey)
        }
    }

    static func loadSaved() -> LocalGame? {
        guard let data = UserDefaults.standard.data(forKey: saveKey),
              let saved = try? JSONDecoder().decode(Saved.self, from: data),
              saved.state.phase != .gameOver
        else { return nil }
        return LocalGame(settings: saved.settings, state: saved.state)
    }

    static var hasSavedGame: Bool {
        UserDefaults.standard.data(forKey: saveKey) != nil
    }

    static func clearSaved() {
        UserDefaults.standard.removeObject(forKey: saveKey)
    }
}
