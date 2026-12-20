import SwiftUI

/// Shown between rounds and at the end of the game: what each side scored, category by category.
struct RoundSummaryView: View {
    let game: PlayerView
    let mySeat: Int
    var nextLabel: String?
    var online: OnlineInfo?
    /// Nil for spectators, who can't deal.
    var onNext: (() -> Void)?
    var onLeave: () -> Void
    var onPlayAgain: () -> Void

    private var mySide: Int? { game.players.indices.contains(mySeat) ? game.players[mySeat].side : nil }
    private var iWon: Bool { game.winnerSide != nil && game.winnerSide == mySide }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                if game.phase == .gameOver {
                    gameOverHeader
                } else {
                    Text("Round \(game.round) complete")
                        .font(Theme.display(30))
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                breakdown
                if game.phase == .gameOver {
                    gameOverButtons
                } else {
                    Text("First to \(game.config.targetScore) points wins the game.")
                        .font(.subheadline)
                        .foregroundStyle(Theme.muted)
                    if let onNext {
                        Button(nextLabel ?? "Deal round \(game.round + 1)", action: onNext)
                            .buttonStyle(PrimaryButtonStyle())
                            .keyboardShortcut(.defaultAction)
                    } else {
                        waiting("Waiting for a player to deal")
                    }
                }
            }
            .padding(24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .foregroundStyle(Theme.text)
        .background(Theme.feltDark)
        .presentationDetents([.large])
        .presentationBackground(Theme.feltDark)
        #if os(macOS)
        .frame(minWidth: 440, minHeight: 560)
        #endif
    }

    private var gameOverHeader: some View {
        VStack(spacing: 8) {
            Text(iWon ? "🏆" : "🃏").font(.system(size: 64))
            Text(title)
                .font(Theme.display(32))
                .multilineTextAlignment(.center)
            Text("Final score \(game.sides.map { String($0.score) }.joined(separator: " – ")) after \(game.round) \(game.round == 1 ? "round" : "rounds").")
                .font(.subheadline)
                .foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
    }

    private var title: String {
        if iWon { return game.isTeamGame ? "Your team wins!" : "You win!" }
        guard let winner = game.winnerSide else { return "Game over" }
        return "\(game.sideName(winner, mySeat: mySeat)) \(game.isTeamGame ? "win" : "wins")"
    }

    @ViewBuilder private var breakdown: some View {
        if let summary = game.history.last {
            Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 12) {
                GridRow {
                    Color.clear.frame(height: 1)
                    ForEach(summary.results, id: \.side) { result in
                        Text(game.sideName(result.side, mySeat: mySeat))
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(result.side == mySide ? Theme.accent : Theme.text)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity)
                    }
                }
                Divider().gridCellUnsizedAxes(.horizontal)
                ForEach(ScoreCategory.all) { category in
                    GridRow {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(category.label).font(.headline)
                            Text(category.hint).font(.caption).foregroundStyle(Theme.muted)
                        }
                        ForEach(summary.results, id: \.side) { result in
                            let points = category.points(result)
                            HStack(spacing: 4) {
                                Text(category.value(result))
                                    .foregroundStyle(points > 0 ? Theme.capture : Theme.text)
                                if points > 0 {
                                    Text("+\(points)")
                                        .font(.caption.weight(.bold))
                                        .padding(.horizontal, 6).padding(.vertical, 2)
                                        .background(Theme.capture.opacity(0.18), in: Capsule())
                                        .foregroundStyle(Theme.capture)
                                }
                            }
                            .font(.headline.monospacedDigit())
                            .frame(maxWidth: .infinity)
                        }
                    }
                }
                Divider().gridCellUnsizedAxes(.horizontal)
                GridRow {
                    Text("This round").font(.headline)
                    ForEach(summary.results, id: \.side) { result in
                        Text("+\(result.roundPoints)").font(.headline).frame(maxWidth: .infinity)
                    }
                }
                GridRow {
                    Text("Game score").font(.headline)
                    ForEach(summary.results, id: \.side) { result in
                        Text("\(result.totalScore)")
                            .font(Theme.display(28))
                            .foregroundStyle(Theme.accent)
                            .frame(maxWidth: .infinity)
                    }
                }
            }
        }
    }

    @ViewBuilder private var gameOverButtons: some View {
        HStack(spacing: 12) {
            Button(online == nil ? "Home" : "Leave", action: onLeave)
                .buttonStyle(SecondaryButtonStyle())
            if let online, !online.isHost {
                waiting("Waiting for the host")
            } else {
                Button(online == nil ? "Play again" : "Rematch", action: onPlayAgain)
                    .buttonStyle(PrimaryButtonStyle())
                    .keyboardShortcut(.defaultAction)
            }
        }
    }

    private func waiting(_ text: String) -> some View {
        HStack(spacing: 8) {
            ProgressView().controlSize(.small)
            Text(text).font(.subheadline).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
    }
}
