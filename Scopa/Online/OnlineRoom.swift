import Foundation
import Observation

/// A live connection to a multiplayer room on the server.
///
/// The server is authoritative: this class only sends intents ("play this
/// card") and shows whatever state the server sends back. If the connection
/// drops, it reconnects with the same device token and gets its seat back.
@MainActor
@Observable
final class OnlineRoom: GameSession {
    let code: String
    private let playerName: String

    private(set) var room: RoomView?
    private(set) var game: PlayerView?
    private(set) var staged: StagedPlay?
    private(set) var message: String?
    private(set) var scopa: ScopaMoment?
    /// True while trying to get the connection back.
    private(set) var reconnecting = false
    /// Set when the room no longer exists (expired or wrong code).
    private(set) var closedReason: String?
    /// A short-lived notice, e.g. a rejected action.
    var notice: String?

    @ObservationIgnored private var socket: URLSessionWebSocketTask?
    @ObservationIgnored private var connection: Task<Void, Never>?

    init(code: String, playerName: String) {
        self.code = code
        let name = playerName.trimmingCharacters(in: .whitespaces)
        self.playerName = name.isEmpty ? "Player" : name
    }

    // MARK: - GameSession

    var mySeat: Int { room?.yourSeat ?? -1 }

    var online: OnlineInfo? {
        guard let room else { return nil }
        return OnlineInfo(
            roomCode: code,
            reconnecting: reconnecting,
            seatConnected: room.seats.map { $0?.connected ?? false },
            seatIsBot: room.seats.map { $0?.isBot ?? false },
            isHost: room.youAreHost
        )
    }

    func play(cardId: String, captureIds: [String]) { send(.play(cardId: cardId, captureIds: captureIds)) }
    func nextRound() { send(.nextRound) }
    func replaceWithBot(seat: Int) { send(.replaceWithBot(seat)) }

    // MARK: - Lobby actions

    func takeSeat(_ seat: Int) { send(.takeSeat(seat)) }
    func addBot(_ seat: Int) { send(.addBot(seat)) }
    func clearSeat(_ seat: Int) { send(.clearSeat(seat)) }
    func start() { send(.start) }
    func rematch() { send(.rematch) }
    func update(_ settings: RoomSettings) { send(.setSettings(settings)) }

    // MARK: - Connection

    func connect() {
        guard connection == nil else { return }
        connection = Task { [weak self] in
            await self?.runConnection()
        }
    }

    /// Reconnect right away (e.g. the app came back to the foreground).
    func reconnectIfNeeded() {
        guard reconnecting || connection == nil, closedReason == nil else { return }
        connection?.cancel()
        connection = nil
        socket?.cancel(with: .goingAway, reason: nil)
        socket = nil
        connect()
    }

    func leave() {
        send(.leave)
        connection?.cancel()
        connection = nil
        // Give the leave message a moment to go out before closing.
        let socket = self.socket
        self.socket = nil
        Task {
            try? await Task.sleep(for: .milliseconds(300))
            socket?.cancel(with: .normalClosure, reason: nil)
        }
    }

    private func runConnection() async {
        var attempt = 0
        while !Task.isCancelled && closedReason == nil {
            let task = URLSession.shared.webSocketTask(with: ServerAPI.socketURL(code: code))
            socket = task
            task.resume()
            // Keep-alive so mobile networks don't drop an idle connection.
            let keepAlive = Task {
                while !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(25))
                    try? await task.send(.string("ping"))
                }
            }
            do {
                try await task.send(.string(ClientMessage.hello(token: DeviceIdentity.token, name: playerName).encoded()))
                while !Task.isCancelled {
                    let message = try await task.receive()
                    attempt = 0
                    reconnecting = false
                    handle(message)
                }
            } catch {
                // Fall through to reconnect.
            }
            keepAlive.cancel()
            task.cancel(with: .goingAway, reason: nil)
            if socket === task { socket = nil }
            if Task.isCancelled { return }

            reconnecting = true
            // A missing room won't come back: stop instead of retrying forever.
            if await roomIsGone() {
                closedReason = "This room has closed. Rooms close after 12 hours without play."
                return
            }
            attempt += 1
            let delay = min(8.0, 0.5 * pow(1.7, Double(attempt)))
            try? await Task.sleep(for: .seconds(delay))
        }
    }

    /// True only when the server definitely says the room doesn't exist
    /// (a network error just means "try again").
    private func roomIsGone() async -> Bool {
        do {
            return try await ServerAPI.roomInfo(code: code) == nil
        } catch {
            return false
        }
    }

    private func send(_ message: ClientMessage) {
        guard let socket, let text = try? message.encoded() else {
            notice = "Not connected yet — try again in a moment."
            return
        }
        Task {
            try? await socket.send(.string(text))
        }
    }

    private func handle(_ message: URLSessionWebSocketTask.Message) {
        guard case .string(let text) = message, text != "pong",
              let decoded = try? JSONDecoder().decode(ServerMessage.self, from: Data(text.utf8))
        else { return }

        switch decoded {
        case let .state(room, game, events, staged):
            self.room = room
            self.game = game
            self.staged = staged
            if game == nil { self.message = nil }
            if events.contains(where: { $0.type == "played" }), let game, let play = game.lastPlay {
                self.message = game.describe(play, mySeat: room.yourSeat ?? -1)
                if play.scopa { scopa = ScopaMoment(seat: play.seat) }
            }
        case let .error(code, _):
            notice = Self.describeError(code)
        }
    }

    private static func describeError(_ code: String) -> String {
        switch code {
        case "not-host": "Only the host can do that."
        case "seat-taken": "Someone just took that seat."
        case "seats-not-filled": "Fill every seat (add a computer player) to start."
        case "too-many-players": "There are too many players for that size of game."
        case "player-connected": "That player is back online."
        case "move-rejected": "That move isn't allowed."
        default: "Something went wrong (\(code))."
        }
    }
}
