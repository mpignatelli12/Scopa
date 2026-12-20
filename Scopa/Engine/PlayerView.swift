import Foundation

// Swift port of web/engine/src/view.ts. This is also exactly the `game` object
// the multiplayer server sends, so the same type powers offline and online play.

/// What one player is allowed to see: no other hands, no deck order, no seed.
struct PlayerView: Codable, Equatable, Sendable {
    struct Player: Codable, Equatable, Sendable {
        var id: String
        var name: String
        var seat: Int
        var side: Int
        var handCount: Int
        /// Only present for the viewer's own seat.
        var hand: [Card]?
    }

    var version = 1
    /// The seat this view was made for, or nil for a spectator.
    var viewerSeat: Int?
    var config: GameConfig
    var players: [Player]
    /// Captured cards are public: every one was face up on the table at some point.
    var sides: [SideState]
    var deckCount: Int
    var table: [Card]
    var dealer: Int
    var currentPlayer: Int
    var lastCapturerSide: Int?
    var round: Int
    var phase: Phase
    var lastPlay: PlayEvent?
    var history: [RoundSummary]
    var winnerSide: Int?
}

extension GameState {
    /// Strips hidden information so the state can be shown to `seat` (nil = spectator).
    func view(for seat: Int?) -> PlayerView {
        PlayerView(
            viewerSeat: seat,
            config: config,
            players: players.map { player in
                PlayerView.Player(
                    id: player.id,
                    name: player.name,
                    seat: player.seat,
                    side: player.side,
                    handCount: player.hand.count,
                    hand: player.seat == seat ? player.hand : nil
                )
            },
            sides: sides,
            deckCount: deck.count,
            table: table,
            dealer: dealer,
            currentPlayer: currentPlayer,
            lastCapturerSide: lastCapturerSide,
            round: round,
            phase: phase,
            lastPlay: lastPlay,
            history: history,
            winnerSide: winnerSide
        )
    }
}

extension PlayerView {
    var isTeamGame: Bool { players.count == 4 }

    /// The viewer's own player, if they're seated.
    var me: Player? { viewerSeat.flatMap { players.indices.contains($0) ? players[$0] : nil } }

    var cardsInHands: Int { players.reduce(0) { $0 + $1.handCount } }

    /// True when the next card played will be the final card of the round.
    var isLastPlay: Bool { deckCount == 0 && cardsInHands == 1 }
}
