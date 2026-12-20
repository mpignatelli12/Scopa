import Foundation

// Swift port of web/engine/src/captures.ts.

/// Every legal capture for `played` given the cards on the table.
///
/// - If table cards share the played card's rank, the player must take exactly
///   one of them (a sum combination isn't allowed).
/// - Otherwise any combination of table cards summing to the played rank may be taken.
/// - An empty result means the card can't capture and goes onto the table.
///
/// The order of the results matches the TypeScript engine exactly.
func findCaptures(_ played: Card, table: [Card]) -> [[Card]] {
    let sameRank = table.filter { $0.rank == played.rank }
    if !sameRank.isEmpty {
        return sameRank.map { [$0] }
    }

    var results: [[Card]] = []
    var current: [Card] = []

    // Depth-first search over subsets, pruning once the running sum overshoots.
    func search(from start: Int, remaining: Int) {
        if remaining == 0 {
            results.append(current)
            return
        }
        for index in start..<table.count {
            let card = table[index]
            if card.rank > remaining { continue }
            current.append(card)
            search(from: index + 1, remaining: remaining - card.rank)
            current.removeLast()
        }
    }
    search(from: 0, remaining: played.rank)
    return results
}

/// True when `captureIds` (a set of table card IDs) is one of the legal captures for `played`.
func isLegalCapture(_ played: Card, table: [Card], captureIds: [String]) -> Bool {
    let options = findCaptures(played, table: table)
    if captureIds.isEmpty { return options.isEmpty }
    let wanted = captureIds.sorted()
    return options.contains { $0.map(\.id).sorted() == wanted }
}
