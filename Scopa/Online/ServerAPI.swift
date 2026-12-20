import Foundation

/// The free Cloudflare server that also hosts the website. The app and the
/// website share it, so iPhone, Mac and browser players can join the same room.
enum ServerAPI {
    static let baseURL: URL = {
        // Developers can point the app at a local server (`npm run dev:server` in web/)
        // by setting SCOPA_SERVER_URL in the scheme's environment variables.
        if let override = ProcessInfo.processInfo.environment["SCOPA_SERVER_URL"], let url = URL(string: override) {
            return url
        }
        guard let url = URL(string: "https://scopa.scopa-server.workers.dev") else {
            preconditionFailure("Invalid server URL")
        }
        return url
    }()

    enum APIError: LocalizedError {
        case unreachable
        case server(String)

        var errorDescription: String? {
            switch self {
            case .unreachable: "Can't reach the game server. Check your connection and try again."
            case .server(let message): message
            }
        }
    }

    /// Creates a room and returns its 4-letter code.
    static func createRoom(name: String, settings: RoomSettings) async throws -> String {
        struct Body: Encodable {
            var token: String
            var name: String
            var settings: RoomSettings
        }
        struct Response: Decodable { var code: String }

        var request = URLRequest(url: baseURL.appending(path: "api/rooms"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(Body(token: DeviceIdentity.token, name: name, settings: settings))

        let (data, response) = try await load(request)
        guard (response as? HTTPURLResponse)?.statusCode == 201 else {
            throw APIError.server("Could not create a room. Please try again.")
        }
        return try JSONDecoder().decode(Response.self, from: data).code
    }

    /// The room's public summary, or nil if no room has that code.
    static func roomInfo(code: String) async throws -> RoomInfo? {
        let (data, response) = try await load(URLRequest(url: baseURL.appending(path: "api/rooms/\(code)")))
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 404 || status == 400 { return nil }
        guard status == 200 else { throw APIError.server("Something went wrong looking up that room.") }
        return try JSONDecoder().decode(RoomInfo.self, from: data)
    }

    /// The WebSocket address for a room.
    static func socketURL(code: String) -> URL {
        var components = URLComponents(url: baseURL.appending(path: "api/rooms/\(code)/ws"), resolvingAgainstBaseURL: false)
        components?.scheme = baseURL.scheme == "http" ? "ws" : "wss"
        return components?.url ?? baseURL
    }

    /// A link friends can open in any browser to join (or type the code in the app).
    static func inviteURL(code: String) -> URL {
        baseURL.appending(path: "r/\(code)")
    }

    private static func load(_ request: URLRequest) async throws -> (Data, URLResponse) {
        do {
            return try await URLSession.shared.data(for: request)
        } catch {
            throw APIError.unreachable
        }
    }
}
