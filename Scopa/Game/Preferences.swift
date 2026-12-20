import Foundation

/// Keys for settings stored with `@AppStorage` (UserDefaults).
enum PrefKey {
    static let sound = "scopa.sound"
    static let haptics = "scopa.haptics"
    /// Green dots on cards that can capture, plus rule tips.
    static let hints = "scopa.hints"
    static let tutorialDone = "scopa.tutorialDone"
    static let playerName = "scopa.playerName"
}

/// This device's secret identity for online rooms. The server uses it to give
/// you your seat back when you reconnect; other players never see it.
enum DeviceIdentity {
    private static let key = "scopa.deviceToken.v1"

    static var token: String {
        if let token = UserDefaults.standard.string(forKey: key), token.count >= 16 {
            return token
        }
        let token = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        UserDefaults.standard.set(token, forKey: key)
        return token
    }
}
