import Foundation

// Swift port of web/engine/src/game.ts: dealing, playing, and round flow.
// GameState is a value type, so "the input state is never mutated" comes for free.

let handSize = 3
let tableSize = 4

/// Number of scoring sides: teams of two with 4 players, otherwise one per player.
func sideCount(playerCount: Int) -> Int {
    playerCount == 4 ? 2 : playerCount
}

func sideForSeat(_ seat: Int, playerCount: Int) -> Int {
    playerCount == 4 ? seat % 2 : seat
}

extension GameState {
    /// Creates a game and deals the first round.
    /// - Parameter dealer: Seat of the first dealer. Defaults to the last seat so seat 0 plays first.
    static func newGame(players: [PlayerInfo], seed: UInt32, config: GameConfig = GameConfig(), dealer: Int? = nil) -> GameState {
        let count = players.count
        precondition((2...4).contains(count), "Scopa supports 2–4 players")
        let dealer = dealer ?? count - 1
        var state = GameState(
            seed: seed,
            config: config,
            players: players.enumerated().map { seat, player in
                PlayerState(id: player.id, name: player.name, seat: seat, side: sideForSeat(seat, playerCount: count), hand: [])
            },
            sides: Array(repeating: SideState(), count: sideCount(playerCount: count)),
            deck: [],
            table: [],
            dealer: dealer,
            currentPlayer: (dealer + 1) % count,
            lastCapturerSide: nil,
            round: 1,
            phase: .playing,
            lastPlay: nil,
            history: [],
            winnerSide: nil
        )
        state.dealRound()
        return state
    }

    /// Shuffles a fresh deck for the round, lays out the table and deals hands.
    /// A table with three or more kings is redealt (they could never be cleared for a scopa).
    private mutating func dealRound() {
        var rng = SeededRandom(seed: deriveSeed(seed, salt: round))
        var deck = shuffled(createDeck(), using: &rng)
        while deck.prefix(tableSize).filter({ $0.rank == 10 }).count >= 3 {
            deck = shuffled(deck, using: &rng)
        }
        table = Array(deck.prefix(tableSize))
        self.deck = Array(deck.dropFirst(tableSize))
        dealHands()
    }

    /// Deals `handSize` cards to each player, starting left of the dealer.
    private mutating func dealHands() {
        let count = players.count
        for offset in 1...count {
            let seat = (dealer + offset) % count
            players[seat].hand = Array(deck.prefix(handSize))
            deck.removeFirst(min(handSize, deck.count))
        }
    }

    /// True when the next card played will be the final card of the round.
    var isLastPlay: Bool {
        deck.isEmpty && players.reduce(0) { $0 + $1.hand.count } == 1
    }

    /// Every legal play for a seat, with explicit capture choices. Empty if it isn't their turn.
    func legalMoves(for seat: Int) -> [PlayMove] {
        guard phase == .playing, currentPlayer == seat, players.indices.contains(seat) else { return [] }
        return players[seat].hand.flatMap { card -> [PlayMove] in
            let options = findCaptures(card, table: table)
            if options.isEmpty { return [PlayMove(seat: seat, cardId: card.id, captureIds: [])] }
            return options.map { PlayMove(seat: seat, cardId: card.id, captureIds: $0.map(\.id)) }
        }
    }

    /// Applies a move and returns the new state plus events describing what happened.
    func applying(_ move: Move) -> Result<MoveResult, MoveError> {
        switch move {
        case let .play(seat, cardId, captureIds):
            applyingPlay(seat: seat, cardId: cardId, captureIds: captureIds)
        case .nextRound:
            applyingNextRound()
        }
    }

    private func applyingPlay(seat: Int, cardId: String, captureIds requested: [String]?) -> Result<MoveResult, MoveError> {
        guard phase == .playing else { return .failure(.gameNotInProgress) }
        guard currentPlayer == seat else { return .failure(.notYourTurn) }
        guard players.indices.contains(seat), let card = players[seat].hand.first(where: { $0.id == cardId }) else {
            return .failure(.cardNotInHand)
        }

        // Resolve which table cards are being captured.
        let options = findCaptures(card, table: table)
        let captureIds: [String]
        if let requested {
            if requested.isEmpty && !options.isEmpty { return .failure(.mustCapture) }
            guard isLegalCapture(card, table: table, captureIds: requested) else { return .failure(.illegalCapture) }
            captureIds = requested
        } else {
            if options.count > 1 { return .failure(.ambiguousCapture) }
            captureIds = options.first?.map(\.id) ?? []
        }

        var state = self
        var events: [GameEvent] = []
        let side = state.players[seat].side
        let lastPlay = state.isLastPlay

        state.players[seat].hand.removeAll { $0.id == card.id }

        var captured: [Card] = []
        var scopa = false
        if !captureIds.isEmpty {
            let ids = Set(captureIds)
            captured = state.table.filter { ids.contains($0.id) }
            state.table.removeAll { ids.contains($0.id) }
            state.sides[side].captured.append(card)
            state.sides[side].captured.append(contentsOf: captured)
            state.lastCapturerSide = side
            // Clearing the table is a scopa — except on the very last play of the round.
            if state.table.isEmpty && !lastPlay {
                scopa = true
                state.sides[side].scope += 1
            }
        } else {
            state.table.append(card)
        }

        let playEvent = PlayEvent(seat: seat, card: card, captured: captured, scopa: scopa)
        state.lastPlay = playEvent
        events.append(.played(playEvent))

        state.currentPlayer = (state.currentPlayer + 1) % state.players.count

        if state.players.allSatisfy({ $0.hand.isEmpty }) {
            if !state.deck.isEmpty {
                state.dealHands()
                events.append(.dealt(round: state.round, handSize: handSize, deckRemaining: state.deck.count))
            } else {
                state.endRound(events: &events)
            }
        }
        return .success(MoveResult(state: state, events: events))
    }

    /// Sweeps leftovers to the last capturer, scores the round, and checks for a winner.
    private mutating func endRound(events: inout [GameEvent]) {
        if !table.isEmpty, let lastCapturerSide {
            let cards = table
            sides[lastCapturerSide].captured.append(contentsOf: cards)
            table = []
            events.append(.tableSwept(side: lastCapturerSide, cards: cards))
        }

        let results = scoreSides(sides)
        for result in results {
            sides[result.side].score = result.totalScore
        }
        let summary = RoundSummary(round: round, results: results)
        history.append(summary)
        events.append(.roundEnded(summary))

        if let winner = findWinner() {
            phase = .gameOver
            winnerSide = winner
            events.append(.gameEnded(winnerSide: winner))
        } else {
            phase = .roundOver
        }
    }

    /// The game ends once a side reaches the target. The highest score wins;
    /// if the top scores are tied, another round is played.
    private func findWinner() -> Int? {
        let scores = sides.map(\.score)
        guard let best = scores.max(), best >= config.targetScore else { return nil }
        let leaders = scores.indices.filter { scores[$0] == best }
        return leaders.count == 1 ? leaders[0] : nil
    }

    private func applyingNextRound() -> Result<MoveResult, MoveError> {
        guard phase == .roundOver else { return .failure(.roundNotOver) }
        var state = self
        let count = state.players.count

        state.round += 1
        state.dealer = (state.dealer + 1) % count
        state.currentPlayer = (state.dealer + 1) % count
        state.lastCapturerSide = nil
        state.lastPlay = nil
        state.phase = .playing
        for index in state.sides.indices {
            state.sides[index].captured = []
            state.sides[index].scope = 0
        }
        state.dealRound()

        return .success(MoveResult(state: state, events: [
            .roundStarted(round: state.round, dealer: state.dealer),
            .dealt(round: state.round, handSize: handSize, deckRemaining: state.deck.count),
        ]))
    }
}
