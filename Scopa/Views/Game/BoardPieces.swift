import SwiftUI

/// An opponent: avatar, name, what they're doing, their face-down cards, and
/// (once per side) their capture pile.
struct OpponentView: View {
    let game: PlayerView
    let seat: Int
    let mySeat: Int
    var showPile: Bool
    /// Several opponents share the row, so use a tighter layout.
    var compact: Bool
    var isBot = false
    var offline = false
    var onReplaceWithBot: (() -> Void)?

    private var player: PlayerView.Player { game.players[seat] }
    private var active: Bool { game.phase == .playing && game.currentPlayer == seat }
    private var partner: Bool {
        game.isTeamGame && game.players.indices.contains(mySeat) && player.side == game.players[mySeat].side
    }

    private var role: String {
        if offline { return active ? "Offline · waiting" : "Offline" }
        if active { return "Thinking…" }
        if partner { return "Partner" }
        return game.dealer == seat ? "Dealer" : " "
    }

    var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 8) {
                avatar
                VStack(alignment: .leading, spacing: 1) {
                    Text(player.name).font(.subheadline.weight(.semibold)).lineLimit(1)
                    Text(role)
                        .font(.caption)
                        .foregroundStyle(active ? Theme.accent : offline ? Theme.danger : Theme.muted)
                        .lineLimit(1)
                }
                if !compact {
                    Spacer(minLength: 4)
                    handBacks
                    if showPile {
                        CapturePileView(side: game.sides[player.side], label: player.name)
                            .frame(width: 48)
                    }
                }
            }
            if compact {
                HStack(spacing: 6) {
                    handBacks
                    if showPile {
                        Spacer(minLength: 0)
                        CapturePileView(side: game.sides[player.side], label: player.name, small: true)
                    }
                }
            }
            if let onReplaceWithBot {
                Button("🤖 Let the computer play", action: onReplaceWithBot)
                    .font(.caption.weight(.semibold))
                    .buttonStyle(.glass)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(active ? Theme.accent : partner ? Theme.capture.opacity(0.4) : Theme.panelBorder, lineWidth: active ? 2 : 1)
        )
        .opacity(offline ? 0.7 : 1)
        .accessibilityElement(children: .combine)
    }

    private var avatar: some View {
        Text(isBot ? "🤖" : String(player.name.prefix(1)).uppercased())
            .font(.headline)
            .foregroundStyle(Theme.text)
            .frame(width: 34, height: 34)
            .background(partner ? Theme.capture.opacity(0.35) : Theme.suit(.cups).opacity(0.8), in: Circle())
    }

    private var handBacks: some View {
        HStack(spacing: -8) {
            ForEach(0..<player.handCount, id: \.self) { _ in
                CardBackView(width: compact ? 16 : 22)
            }
        }
        .accessibilityLabel("\(player.handCount) cards in hand")
    }
}

/// A side's captured cards: the most recent one face up, with a count.
struct CapturePileView: View {
    let side: SideState
    let label: String
    var small = false

    var body: some View {
        let width: CGFloat = small ? 22 : 34
        VStack(spacing: 3) {
            ZStack {
                if let top = side.captured.last {
                    if side.captured.count > 1 {
                        CardBackView(width: width).rotationEffect(.degrees(-8)).offset(x: -3)
                    }
                    CardView(card: top, width: width, compact: true)
                        .rotationEffect(.degrees(4))
                } else {
                    RoundedRectangle(cornerRadius: width * 0.11)
                        .strokeBorder(Theme.panelBorder, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
                        .frame(width: width, height: width * 1.5)
                }
            }
            .frame(height: width * 1.5 + 4)
            HStack(spacing: 3) {
                Text("\(side.captured.count)").monospacedDigit()
                if side.scope > 0 {
                    Text("· \(side.scope)🧹")
                }
            }
            .font(.caption2.weight(.bold))
            .foregroundStyle(Theme.muted)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label): \(side.captured.count) cards captured, \(side.scope) scope")
    }
}

/// Lays cards out in centered rows, wrapping when the table gets crowded.
struct FlowLayout: Layout {
    var spacing: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(subviews, maxWidth: proposal.width ?? .infinity)
        let width = rows.map(\.width).max() ?? 0
        let height = rows.map(\.height).reduce(0, +) + spacing * CGFloat(max(0, rows.count - 1))
        return CGSize(width: width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let rows = arrange(subviews, maxWidth: bounds.width)
        let total = rows.map(\.height).reduce(0, +) + spacing * CGFloat(max(0, rows.count - 1))
        var y = bounds.midY - total / 2
        for row in rows {
            var x = bounds.midX - row.width / 2
            for index in row.indices {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(at: CGPoint(x: x, y: y + (row.height - size.height) / 2), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row {
        var indices: [Int] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    private func arrange(_ subviews: Subviews, maxWidth: CGFloat) -> [Row] {
        var rows: [Row] = []
        var current = Row()
        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let needed = current.indices.isEmpty ? size.width : current.width + spacing + size.width
            if needed > maxWidth && !current.indices.isEmpty {
                rows.append(current)
                current = Row()
            }
            current.width = current.indices.isEmpty ? size.width : current.width + spacing + size.width
            current.height = max(current.height, size.height)
            current.indices.append(index)
        }
        if !current.indices.isEmpty { rows.append(current) }
        return rows
    }
}

/// The five scoring categories, used by the live tracker and the round summary.
struct ScoreCategory: Identifiable, Sendable {
    let id: String
    let label: String
    let hint: String
    let value: @Sendable (SideRoundResult) -> String
    let points: @Sendable (SideRoundResult) -> Int

    static let all: [ScoreCategory] = [
        ScoreCategory(id: "cards", label: "Cards", hint: "Most cards captured", value: { "\($0.cardCount)" }, points: { $0.points.cards }),
        ScoreCategory(id: "coins", label: "Denari", hint: "Most coins (gold) captured", value: { "\($0.coinCount)" }, points: { $0.points.coins }),
        ScoreCategory(id: "settebello", label: "Settebello", hint: "Captured the 7 of coins", value: { $0.hasSettebello ? "★" : "–" }, points: { $0.points.settebello }),
        ScoreCategory(id: "primiera", label: "Primiera", hint: "Best 7s, 6s and aces across all four suits", value: { $0.primiera.map(String.init) ?? "–" }, points: { $0.points.primiera }),
        ScoreCategory(id: "scope", label: "Scope", hint: "Times the table was swept clean", value: { "\($0.scope)" }, points: { $0.points.scope }),
    ]
}

/// Live scoreboard: each side's game score, plus — when expanded — who is
/// currently winning each category this round (the fastest way to learn what matters).
struct ScoreTrackerView: View {
    let game: PlayerView
    let mySeat: Int
    @State private var expanded = false

    var body: some View {
        let results = scoreSides(game.sides)
        let mySide = game.players.indices.contains(mySeat) ? game.players[mySeat].side : -1
        VStack(spacing: 10) {
            Button {
                withAnimation(.snappy) { expanded.toggle() }
            } label: {
                HStack(spacing: 14) {
                    ForEach(results, id: \.side) { result in
                        let score = game.sides[result.side].score
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                Text(game.sideName(result.side, mySeat: mySeat))
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(result.side == mySide ? Theme.accent : Theme.text)
                                    .lineLimit(1)
                                Spacer(minLength: 2)
                                if result.roundPoints > 0 {
                                    Text("+\(result.roundPoints)")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(Theme.capture)
                                }
                                Text("\(score)")
                                    .font(Theme.display(22))
                                    .monospacedDigit()
                                    .contentTransition(.numericText())
                            }
                            ScoreBar(
                                fraction: min(1, Double(score) / Double(game.config.targetScore)),
                                color: result.side == mySide ? Theme.accent : Theme.muted
                            )
                        }
                    }
                    Image(systemName: "chevron.down")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(Theme.muted)
                        .rotationEffect(.degrees(expanded ? 180 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(expanded ? "Hide the category breakdown" : "Show who leads each category")

            if expanded {
                VStack(spacing: 6) {
                    Text("This round so far · first to \(game.config.targetScore) wins")
                        .font(.caption)
                        .foregroundStyle(Theme.muted)
                    Grid(horizontalSpacing: 10, verticalSpacing: 4) {
                        ForEach(ScoreCategory.all) { category in
                            GridRow {
                                Text(category.label)
                                    .font(.caption.weight(.semibold))
                                    .gridColumnAlignment(.leading)
                                ForEach(results, id: \.side) { result in
                                    let leading = category.points(result) > 0
                                    Text(category.value(result))
                                        .font(.caption.weight(leading ? .bold : .regular))
                                        .foregroundStyle(leading ? Theme.capture : Theme.muted)
                                        .frame(maxWidth: .infinity)
                                }
                            }
                        }
                    }
                }
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Theme.panelBorder))
    }
}

/// Thin progress bar toward the target score.
struct ScoreBar: View {
    var fraction: Double
    var color: Color

    var body: some View {
        Capsule()
            .fill(Color.white.opacity(0.1))
            .frame(height: 4)
            .overlay(alignment: .leading) {
                GeometryReader { geometry in
                    Capsule().fill(color).frame(width: geometry.size.width * fraction)
                }
            }
            .accessibilityHidden(true)
    }
}
