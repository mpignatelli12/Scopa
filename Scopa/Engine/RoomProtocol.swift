import Foundation

// Swift port of web/engine/src/protocol.ts — the multiplayer wire protocol.
// The app talks to the same server as the website, so players on iPhone, Mac
// and the web can all sit at the same table.
//
// Flow: POST /api/rooms → { code }; open a WebSocket to /api/rooms/{code}/ws;
// send `hello` with your secret token; the server replies with `state` after
// every change. The text "ping" is answered with "pong".

struct RoomSettings: Codable, Equatable, Sendable {
    var playerCount: Int = 2
    var targetScore: Int = 11
    var botDifficulty: Difficulty = .normal
}

enum RoomStatus: String, Codable, Sendable {
    case lobby, playing
}

struct SeatView: Codable, Equatable, Sendable {
    var seat: Int
    var name: String
    var isBot: Bool
    /// Has an open connection right now (bots are always "connected").
    var connected: Bool
    var isHost: Bool
    var isYou: Bool
}

struct RoomView: Codable, Equatable, Sendable {
    var code: String
    var status: RoomStatus
    var settings: RoomSettings
    /// One entry per seat; nil means the seat is open.
    var seats: [SeatView?]
    var yourSeat: Int?
    var youAreHost: Bool
    var spectators: Int
}

/// Public summary from `GET /api/rooms/{code}` (for the join screen).
struct RoomInfo: Codable, Equatable, Sendable {
    struct Player: Codable, Equatable, Sendable {
        var name: String
        var isBot: Bool
    }

    var code: String
    var status: RoomStatus
    var settings: RoomSettings
    var openSeats: Int
    var players: [Player]
}

/// A card a computer player is about to play, shown briefly before it lands.
struct StagedPlay: Codable, Equatable, Sendable {
    var seat: Int
    var card: Card
    var captureIds: [String]
}

// MARK: - Client → server

enum ClientMessage: Sendable {
    case hello(token: String, name: String)
    case setSettings(RoomSettings)
    case takeSeat(Int)
    case addBot(Int)
    case clearSeat(Int)
    case start
    case play(cardId: String, captureIds: [String])
    case nextRound
    case rematch
    case replaceWithBot(Int)
    case leave

    /// The JSON text sent over the WebSocket.
    func encoded() throws -> String {
        var object: [String: Any]
        switch self {
        case let .hello(token, name): object = ["type": "hello", "token": token, "name": name]
        case let .setSettings(settings):
            object = ["type": "setSettings", "settings": [
                "playerCount": settings.playerCount,
                "targetScore": settings.targetScore,
                "botDifficulty": settings.botDifficulty.rawValue,
            ]]
        case let .takeSeat(seat): object = ["type": "takeSeat", "seat": seat]
        case let .addBot(seat): object = ["type": "addBot", "seat": seat]
        case let .clearSeat(seat): object = ["type": "clearSeat", "seat": seat]
        case .start: object = ["type": "start"]
        case let .play(cardId, captureIds): object = ["type": "play", "cardId": cardId, "captureIds": captureIds]
        case .nextRound: object = ["type": "nextRound"]
        case .rematch: object = ["type": "rematch"]
        case let .replaceWithBot(seat): object = ["type": "replaceWithBot", "seat": seat]
        case .leave: object = ["type": "leave"]
        }
        let data = try JSONSerialization.data(withJSONObject: object)
        return String(decoding: data, as: UTF8.self)
    }
}

// MARK: - Server → client

/// Only the parts of an event the app reacts to (sounds, haptics, the scopa banner).
struct WireEvent: Codable, Equatable, Sendable {
    var type: String
    var seat: Int?
    var scopa: Bool?
}

enum ServerMessage: Decodable, Sendable {
    case state(room: RoomView, game: PlayerView?, events: [WireEvent], staged: StagedPlay?)
    case error(code: String, detail: String?)

    private enum CodingKeys: String, CodingKey {
        case type, room, game, events, staged, code, detail
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        switch try container.decode(String.self, forKey: .type) {
        case "state":
            self = .state(
                room: try container.decode(RoomView.self, forKey: .room),
                game: try container.decodeIfPresent(PlayerView.self, forKey: .game),
                events: try container.decodeIfPresent([WireEvent].self, forKey: .events) ?? [],
                staged: try container.decodeIfPresent(StagedPlay.self, forKey: .staged)
            )
        case "error":
            self = .error(
                code: try container.decode(String.self, forKey: .code),
                detail: try container.decodeIfPresent(String.self, forKey: .detail)
            )
        case let other:
            throw DecodingError.dataCorruptedError(forKey: .type, in: container, debugDescription: "Unknown message \(other)")
        }
    }
}

enum RoomCode {
    static let alphabet = Set("ABCDEFGHJKMNPQRSTUVWXYZ23456789")
    static let length = 4

    /// Uppercases and validates a typed room code; nil if it can't be one.
    static func normalize(_ input: String) -> String? {
        let code = input.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard code.count == length, code.allSatisfy(alphabet.contains) else { return nil }
        return code
    }
}
