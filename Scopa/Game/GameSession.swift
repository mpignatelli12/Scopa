import Foundation

/// A scopa just happened (drives the banner, sound and haptics).
struct ScopaMoment: Equatable {
    let id = UUID()
    let seat: Int
}

/// Tutorial guidance shown instead of the usual play-by-play ticker.
struct Coach: Equatable {
    var text: String
    /// Cards to make glow (what to play and what to take).
    var highlightIDs: Set<String>
}

/// Extra state for games played online.
struct OnlineInfo: Equatable {
    var roomCode: String
    var reconnecting: Bool
    var seatConnected: [Bool]
    var seatIsBot: [Bool]
    var isHost: Bool
}

/// Everything the game board needs from whoever runs the game.
///
/// One `GameView` serves three kinds of game — against the computer
/// (`LocalGame`), the guided tutorial (`TutorialGame`), and online rooms
/// (`OnlineRoom`) — just like the web app's `GameController`.
@MainActor
protocol GameSession: AnyObject {
    /// The seat this device plays (-1 when watching).
    var mySeat: Int { get }
    /// A card an opponent is about to play, shown briefly before it lands.
    var staged: StagedPlay? { get }
    /// Play-by-play line, e.g. "Giulia played 7 Coppe and took 3 + 4."
    var message: String? { get }
    var scopa: ScopaMoment? { get }
    var coach: Coach? { get }
    /// Overrides "Deal round N" on the round summary.
    var nextRoundLabel: String? { get }
    var online: OnlineInfo? { get }

    func play(cardId: String, captureIds: [String])
    func nextRound()
    func replaceWithBot(seat: Int)
}

extension GameSession {
    var coach: Coach? { nil }
    var nextRoundLabel: String? { nil }
    var online: OnlineInfo? { nil }
    func replaceWithBot(seat: Int) {}
}

// MARK: - Names and descriptions

extension PlayerView {
    func seatName(_ seat: Int, mySeat: Int) -> String {
        if seat == mySeat { return "You" }
        return players.indices.contains(seat) ? players[seat].name : "Player \(seat + 1)"
    }

    func sideName(_ side: Int, mySeat: Int) -> String {
        if isTeamGame {
            // Spectators have no team of their own.
            guard players.indices.contains(mySeat) else { return "Team \(side + 1)" }
            return side == players[mySeat].side ? "Your team" : "Opponents"
        }
        return seatName(side, mySeat: mySeat)
    }

    func describe(_ play: PlayEvent, mySeat: Int) -> String {
        let who = seatName(play.seat, mySeat: mySeat)
        if play.captured.isEmpty {
            return "\(who) played \(play.card.shortLabel) onto the table."
        }
        let taken = play.captured.map { String($0.rank) }.joined(separator: " + ")
        return "\(who) played \(play.card.shortLabel) and took \(taken)\(play.scopa ? " — Scopa!" : ".")"
    }
}
