import Foundation

// Swift port of web/engine/src/ai.ts. The computer opponents make the same
// choices as on the website (given the same random numbers).

enum Difficulty: String, Codable, CaseIterable, Sendable {
    /// Any legal move at random.
    case easy
    /// Greedy heuristic: grab valuable cards and scope, avoid leaving an easy scopa.
    case normal
}

extension GameState {
    /// Picks a move for the computer player at `seat`.
    /// - Parameter random: Source of numbers in [0, 1). Defaults to the system generator.
    func chooseAIMove(for seat: Int, difficulty: Difficulty, random: () -> Double = { Double.random(in: 0..<1) }) -> PlayMove? {
        let moves = legalMoves(for: seat)
        if moves.isEmpty { return nil }
        if difficulty == .easy {
            return moves[Int((random() * Double(moves.count)).rounded(.down))]
        }

        var best: PlayMove?
        var bestScore = -Double.infinity
        for move in moves {
            // Tiny random jitter so the computer isn't perfectly predictable between equal options.
            let score = evaluate(move) + random() * 0.01
            if score > bestScore {
                bestScore = score
                best = move
            }
        }
        return best
    }

    /// Heuristic value of a move from the mover's perspective (higher is better).
    func evaluate(_ move: PlayMove) -> Double {
        guard players.indices.contains(move.seat),
              let card = players[move.seat].hand.first(where: { $0.id == move.cardId })
        else { return -.infinity }

        let captureIds = Set(move.captureIds)
        let captured = table.filter { captureIds.contains($0.id) }
        let remainingTable = captured.isEmpty ? table + [card] : table.filter { !captureIds.contains($0.id) }

        var score = 0.0
        if !captured.isEmpty {
            let pile = [card] + captured
            score += 10 // capturing is almost always better than dropping
            score += Double(pile.count) // the "most cards" category
            score += pile.reduce(0) { $0 + cardWorth($1) }
            if remainingTable.isEmpty && !isLastPlay { score += 30 } // scopa!
        } else {
            // Dropping gives the card away; prefer throwing low-worth cards.
            score -= cardWorth(card) * 1.5
        }

        // Danger: a small table total means the next player might clear it for a scopa.
        let tableSum = remainingTable.reduce(0) { $0 + $1.rank }
        let someoneStillHasCards = !deck.isEmpty || players.contains { $0.seat != move.seat && !$0.hand.isEmpty }
        if !remainingTable.isEmpty && tableSum <= 10 && someoneStillHasCards {
            score -= 8
        }
        return score
    }
}

/// How much a card helps with scoring categories beyond raw card count.
private func cardWorth(_ card: Card) -> Double {
    var worth = 0.0
    if card.isSettebello { worth += 12 }
    if card.suit == .coins { worth += 1.5 }
    if card.rank == 7 { worth += 4 } // primiera
    else if card.rank == 6 { worth += 2 }
    else if card.rank == 1 { worth += 1 }
    return worth
}

extension PlayerView {
    /// Suggests the best move for the viewer using only what they can see.
    /// Powers the Hint button, offline and online.
    func suggestedMove() -> PlayMove? {
        guard let seat = viewerSeat else { return nil }
        // Hidden cards become placeholders: the heuristic only uses their counts.
        func placeholders(_ count: Int) -> [Card] { Array(repeating: Card(.clubs, 10), count: count) }
        let state = GameState(
            version: version,
            seed: 0,
            config: config,
            players: players.map {
                PlayerState(id: $0.id, name: $0.name, seat: $0.seat, side: $0.side, hand: $0.hand ?? placeholders($0.handCount))
            },
            sides: sides,
            deck: placeholders(deckCount),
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
        return state.chooseAIMove(for: seat, difficulty: .normal, random: { 0 })
    }
}
