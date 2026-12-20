import Foundation

// Swift port of web/engine/src/cards.ts. The two engines must stay identical:
// ScopaTests replays games exported from the TypeScript engine to prove it.

/// The four Italian suits, in deck order.
enum Suit: String, Codable, CaseIterable, Sendable {
    case coins, cups, swords, clubs

    /// Traditional Italian name.
    var italianName: String {
        switch self {
        case .coins: "Denari"
        case .cups: "Coppe"
        case .swords: "Spade"
        case .clubs: "Bastoni"
        }
    }
}

/// A card from the 40-card Italian deck. Ranks run 1–10 (8 = Fante, 9 = Cavallo, 10 = Re).
///
/// IDs are deterministic (`"coins-7"`) so every client and the server agree on
/// which card is which.
struct Card: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let suit: Suit
    let rank: Int

    init(_ suit: Suit, _ rank: Int) {
        self.id = "\(suit.rawValue)-\(rank)"
        self.suit = suit
        self.rank = rank
    }

    /// Parses an ID like `"cups-10"`. Returns nil for anything else.
    init?(id: String) {
        let parts = id.split(separator: "-")
        guard parts.count == 2,
              let suit = Suit(rawValue: String(parts[0])),
              let rank = Int(parts[1]), (1...10).contains(rank),
              String(rank) == parts[1]
        else { return nil }
        self.init(suit, rank)
    }

    static let settebelloID = "coins-7"

    var isSettebello: Bool { id == Card.settebelloID }

    /// "Asso", "Due", … "Re".
    var rankName: String {
        ["Asso", "Due", "Tre", "Quattro", "Cinque", "Sei", "Sette", "Fante", "Cavallo", "Re"][rank - 1]
    }

    /// "Sette di Denari".
    var label: String { "\(rankName) di \(suit.italianName)" }

    /// Short label like "7 Coppe".
    var shortLabel: String { "\(rank) \(suit.italianName)" }

    /// Primiera point value of this card's rank.
    var primieraValue: Int {
        switch rank {
        case 7: 21
        case 6: 18
        case 1: 16
        case 5: 15
        case 4: 14
        case 3: 13
        case 2: 12
        default: 10
        }
    }
}

/// A fresh, ordered 40-card deck (coins 1–10, cups 1–10, swords, clubs).
func createDeck() -> [Card] {
    Suit.allCases.flatMap { suit in (1...10).map { Card(suit, $0) } }
}
