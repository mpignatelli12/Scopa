import Foundation

// Swift port of web/engine/src/types.ts. Property names match the TypeScript
// (and therefore the JSON the multiplayer server sends) exactly.

struct GameConfig: Codable, Equatable, Sendable {
    /// Points needed to win the game (traditionally 11).
    var targetScore: Int = 11
}

struct PlayerInfo: Sendable {
    var id: String
    var name: String
}

struct PlayerState: Codable, Equatable, Sendable {
    var id: String
    var name: String
    /// Seat index around the table, 0-based, in turn order.
    var seat: Int
    /// Scoring side. With 4 players, partners sit opposite (seats 0+2 vs 1+3).
    var side: Int
    var hand: [Card]
}

/// A scoring side: a single player, or a team of two in 4-player games.
struct SideState: Codable, Equatable, Sendable {
    var captured: [Card] = []
    var scope: Int = 0
    /// Cumulative game score.
    var score: Int = 0
}

enum Phase: String, Codable, Sendable {
    case playing, roundOver, gameOver
}

/// A card being played, and what it captured.
struct PlayEvent: Codable, Equatable, Sendable {
    var type = "played"
    var seat: Int
    var card: Card
    var captured: [Card]
    var scopa: Bool
}

struct RoundPoints: Codable, Equatable, Sendable {
    var cards: Int
    var coins: Int
    var settebello: Int
    var primiera: Int
    var scope: Int
}

/// Per-side results for one round.
struct SideRoundResult: Codable, Equatable, Sendable {
    var side: Int
    var cardCount: Int
    var coinCount: Int
    var hasSettebello: Bool
    /// Primiera total, or nil if the side is missing a suit (can't win primiera).
    var primiera: Int?
    var scope: Int
    var points: RoundPoints
    var roundPoints: Int
    var totalScore: Int
}

struct RoundSummary: Codable, Equatable, Sendable {
    var round: Int
    var results: [SideRoundResult]
}

/// The complete game, including secrets (the seed and deck). Only the device
/// running the game (or the server) has this; others get a `PlayerView`.
struct GameState: Codable, Equatable, Sendable {
    var version = 1
    /// Master seed. Secret: reveals the deck order.
    var seed: UInt32
    var config: GameConfig
    var players: [PlayerState]
    var sides: [SideState]
    /// Undealt cards; index 0 is the top of the deck.
    var deck: [Card]
    var table: [Card]
    var dealer: Int
    var currentPlayer: Int
    var lastCapturerSide: Int?
    /// 1-based round number.
    var round: Int
    var phase: Phase
    /// The last card played this round, for highlighting.
    var lastPlay: PlayEvent?
    var history: [RoundSummary]
    var winnerSide: Int?
}

// MARK: - Moves

enum Move: Equatable, Sendable {
    /// `captureIds`: the table cards to take. `nil` lets the engine choose when
    /// there is only one option; `[]` explicitly drops the card on the table.
    case play(seat: Int, cardId: String, captureIds: [String]?)
    case nextRound
}

/// A concrete play (what `legalMoves` and the AI return).
struct PlayMove: Equatable, Sendable {
    var seat: Int
    var cardId: String
    var captureIds: [String]

    var move: Move { .play(seat: seat, cardId: cardId, captureIds: captureIds) }
}

// MARK: - Events

enum GameEvent: Equatable, Sendable {
    case played(PlayEvent)
    case dealt(round: Int, handSize: Int, deckRemaining: Int)
    case tableSwept(side: Int, cards: [Card])
    case roundEnded(RoundSummary)
    case roundStarted(round: Int, dealer: Int)
    case gameEnded(winnerSide: Int)
}

enum MoveError: String, Error, Sendable {
    case gameNotInProgress = "game-not-in-progress"
    case notYourTurn = "not-your-turn"
    case cardNotInHand = "card-not-in-hand"
    case illegalCapture = "illegal-capture"
    case mustCapture = "must-capture"
    case ambiguousCapture = "ambiguous-capture"
    case roundNotOver = "round-not-over"
}

struct MoveResult: Sendable {
    var state: GameState
    var events: [GameEvent]
}
