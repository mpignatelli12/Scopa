import Foundation

// Swift port of web/engine/src/scoring.ts.

/// Primiera total for a pile: the best-valued card of each suit, summed.
/// Returns nil when a suit is missing, which disqualifies the side.
func primieraScore(_ cards: [Card]) -> Int? {
    var total = 0
    for suit in Suit.allCases {
        let best = cards.filter { $0.suit == suit }.map(\.primieraValue).max() ?? 0
        if best == 0 { return nil }
        total += best
    }
    return total
}

/// Index of the unique highest value, or nil when there's a tie for first
/// (ties score nothing in Scopa). Nil values never win.
func uniqueLeader(_ values: [Int?]) -> Int? {
    var bestIndex: Int?
    var bestValue = Int.min
    var tied = false
    for (index, value) in values.enumerated() {
        guard let value else { continue }
        if value > bestValue {
            bestValue = value
            bestIndex = index
            tied = false
        } else if value == bestValue {
            tied = true
        }
    }
    return tied ? nil : bestIndex
}

/// Scores the current capture piles. Works mid-round too, so the UI can show
/// who is currently leading each category. `totalScore` = existing score + this round.
func scoreSides(_ sides: [SideState]) -> [SideRoundResult] {
    let cardCounts = sides.map(\.captured.count)
    let coinCounts = sides.map { $0.captured.filter { $0.suit == .coins }.count }
    let primiere = sides.map { primieraScore($0.captured) }

    let cardsLeader = uniqueLeader(cardCounts)
    let coinsLeader = uniqueLeader(coinCounts)
    let primieraLeader = uniqueLeader(primiere)

    return sides.enumerated().map { index, side in
        let hasSettebello = side.captured.contains(where: \.isSettebello)
        let points = RoundPoints(
            cards: cardsLeader == index ? 1 : 0,
            coins: coinsLeader == index ? 1 : 0,
            settebello: hasSettebello ? 1 : 0,
            primiera: primieraLeader == index ? 1 : 0,
            scope: side.scope
        )
        let roundPoints = points.cards + points.coins + points.settebello + points.primiera + points.scope
        return SideRoundResult(
            side: index,
            cardCount: cardCounts[index],
            coinCount: coinCounts[index],
            hasSettebello: hasSettebello,
            primiera: primiere[index],
            scope: side.scope,
            points: points,
            roundPoints: roundPoints,
            totalScore: side.score + roundPoints
        )
    }
}
