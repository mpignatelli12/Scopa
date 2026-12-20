import SwiftUI

/// The game board. Works for games against the computer, the tutorial, and
/// online rooms (anything that implements `GameSession`).
///
/// Interaction, as on the web: tap a card in your hand to see what it can take
/// (green glow), then tap again — or tap a glowing table card, or a "Take…"
/// button — to play it. The engine only allows legal moves.
struct GameView: View {
    let game: PlayerView
    let session: any GameSession
    var onLeave: () -> Void
    var onPlayAgain: () -> Void

    @AppStorage(PrefKey.hints) private var hints = true
    @AppStorage(PrefKey.haptics) private var haptics = true

    @State private var selectedID: String?
    @State private var filter: OptionFilter?
    /// Online: after sending a move, lock the hand until the server answers so a
    /// double-tap can't send a second move.
    @State private var awaitingUpdate = false
    @State private var showRules = false
    @State private var showSettings = false
    @State private var showSummary = false
    @State private var banner: ScopaMoment?
    @Namespace private var cardSpace
    @FocusState private var boardFocused: Bool

    /// Narrows the capture choices: to those containing a tapped table card, or to one exact option (from a hint).
    private enum OptionFilter: Equatable {
        case card(String)
        case option(Set<String>)
    }

    // MARK: - Derived state

    private var mySeat: Int { session.mySeat }
    private var me: PlayerView.Player? { game.players.indices.contains(mySeat) ? game.players[mySeat] : nil }
    private var isSpectator: Bool { me == nil }
    private var hand: [Card] { me?.hand ?? [] }
    private var mySide: Int { me?.side ?? -1 }
    private var isMyTurnNow: Bool { game.phase == .playing && game.currentPlayer == mySeat }
    private var myTurn: Bool { isMyTurnNow && !awaitingUpdate }

    private var selected: Card? { myTurn ? hand.first { $0.id == selectedID } : nil }
    private var options: [[Card]] { selected.map { findCaptures($0, table: game.table) } ?? [] }
    private var visibleOptions: [[Card]] {
        options.filter { option in
            switch filter {
            case nil: true
            case .card(let id): option.contains { $0.id == id }
            case .option(let ids): Set(option.map(\.id)) == ids
            }
        }
    }
    private var highlightedIDs: Set<String> { Set(visibleOptions.flatMap { $0.map(\.id) }) }
    private var focusedIDs: Set<String> {
        if let staged = session.staged { return Set(staged.captureIds) }
        return visibleOptions.count == 1 ? Set(visibleOptions[0].map(\.id)) : []
    }
    private var capturableIDs: Set<String> {
        guard myTurn && hints else { return [] }
        return Set(hand.filter { !findCaptures($0, table: game.table).isEmpty }.map(\.id))
    }
    private var coachIDs: Set<String> { session.coach?.highlightIDs ?? [] }

    /// Opponents in turn order starting after me (left, across, right).
    private var opponentSeats: [Int] {
        let count = game.players.count
        let start = isSpectator ? 0 : mySeat + 1
        return (0..<count).map { (start + $0) % count }.filter { $0 != mySeat }
    }

    // MARK: - Body

    var body: some View {
        GeometryReader { geometry in
            let metrics = Metrics(size: geometry.size)
            VStack(spacing: metrics.spacing) {
                topBar
                if session.online?.reconnecting == true {
                    Label("Reconnecting…", systemImage: "wifi.exclamationmark")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 14).padding(.vertical, 6)
                        .background(Theme.danger.opacity(0.22), in: Capsule())
                        .transition(.move(edge: .top).combined(with: .opacity))
                }
                ScoreTrackerView(game: game, mySeat: mySeat)
                opponents(metrics)
                tableArea(metrics)
                    .frame(maxHeight: .infinity)
                actionBar
                    .frame(minHeight: 56)
                if !isSpectator {
                    myArea(metrics)
                }
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 6)
            .frame(maxWidth: 780)
            .frame(maxWidth: .infinity)
        }
        .background(FeltBackground())
        .animation(.spring(response: 0.42, dampingFraction: 0.82), value: game)
        .animation(.spring(response: 0.42, dampingFraction: 0.82), value: session.staged)
        .animation(.snappy(duration: 0.22), value: selectedID)
        .animation(.snappy(duration: 0.22), value: filter)
        .overlay { scopaBanner }
        #if os(macOS)
        .focusable()
        .focusEffectDisabled()
        .focused($boardFocused)
        .onKeyPress(phases: .down, action: handleKey)
        .onAppear { boardFocused = true }
        #endif
        .onChange(of: game) { old, new in
            awaitingUpdate = false
            // Any change to the hand, table or turn invalidates the selection.
            if old.table != new.table || old.currentPlayer != new.currentPlayer || old.me?.hand != new.me?.hand {
                selectedID = nil
                filter = nil
            }
            playSounds(old: old, new: new)
        }
        .task(id: awaitingUpdate) {
            // Fallback in case the server rejected the move.
            guard awaitingUpdate else { return }
            try? await Task.sleep(for: .seconds(4))
            awaitingUpdate = false
        }
        .task(id: "\(game.phase.rawValue)-\(game.round)") {
            // Let the final sweep animate before the round summary appears.
            if game.phase == .playing {
                showSummary = false
                return
            }
            try? await Task.sleep(for: .milliseconds(1300))
            showSummary = true
            if game.phase == .gameOver {
                SoundEffects.shared.play(game.winnerSide == mySide ? .win : .lose)
            }
        }
        .onChange(of: session.scopa) { _, moment in
            guard let moment else { return }
            banner = moment
            SoundEffects.shared.play(.scopa)
        }
        .onChange(of: isMyTurnNow) { _, nowMyTurn in
            // Online: a gentle ping tells you it's your turn (handy if you looked away).
            if nowMyTurn && session.online != nil { SoundEffects.shared.play(.turn) }
        }
        .sensoryFeedback(trigger: game.lastPlay) { _, play in
            guard haptics, let play else { return nil }
            if play.scopa { return .success }
            return play.captured.isEmpty ? .impact(weight: .light) : .impact(weight: .medium)
        }
        .sensoryFeedback(.selection, trigger: selectedID) { _, new in haptics && new != nil }
        .sheet(isPresented: $showRules) { RulesView() }
        .sheet(isPresented: $showSettings) {
            SettingsView(onRules: {
                showSettings = false
                showRules = true
            })
        }
        .sheet(isPresented: summaryBinding) {
            RoundSummaryView(
                game: game,
                mySeat: mySeat,
                nextLabel: session.nextRoundLabel,
                online: session.online,
                onNext: isSpectator ? nil : { session.nextRound() },
                onLeave: onLeave,
                onPlayAgain: onPlayAgain
            )
            .interactiveDismissDisabled()
        }
    }

    private var summaryBinding: Binding<Bool> {
        Binding(
            get: { showSummary && game.phase != .playing },
            set: { if !$0 { showSummary = false } }
        )
    }

    // MARK: - Top bar

    private var topBar: some View {
        HStack(spacing: 10) {
            Button(action: onLeave) {
                Image(systemName: "chevron.left").font(.headline).frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .accessibilityLabel(session.online == nil ? "Back to home (your game is saved)" : "Leave game")

            Spacer(minLength: 0)
            HStack(spacing: 10) {
                if let code = session.online?.roomCode {
                    Text(code)
                        .font(.footnote.weight(.bold).monospaced())
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(Theme.accent.opacity(0.18), in: Capsule())
                        .foregroundStyle(Theme.accent)
                        .accessibilityLabel("Room \(code)")
                }
                Text("Round \(game.round)")
                HStack(spacing: 4) {
                    CardBackView(width: 11)
                    Text("\(game.deckCount)").monospacedDigit()
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(game.deckCount) cards left in the deck")
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Theme.muted)
            .lineLimit(1)
            Spacer(minLength: 0)

            Button(action: showHint) {
                Image(systemName: "lightbulb.fill").frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .disabled(!myTurn)
            .accessibilityLabel("Hint")
            Button { showSettings = true } label: {
                Image(systemName: "gearshape.fill").frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .accessibilityLabel("Settings and rules")
        }
        .foregroundStyle(Theme.text)
        .padding(.top, 4)
    }

    // MARK: - Opponents

    private func opponents(_ metrics: Metrics) -> some View {
        var pileShown: Set<Int> = isSpectator ? [] : [mySide]
        let panels = opponentSeats.map { seat -> (seat: Int, showPile: Bool) in
            let side = game.players[seat].side
            defer { pileShown.insert(side) }
            return (seat, !pileShown.contains(side))
        }
        return HStack(spacing: 8) {
            ForEach(panels, id: \.seat) { panel in
                let online = session.online
                let offline = online.map { !$0.seatConnected[panel.seat] && !$0.seatIsBot[panel.seat] } ?? false
                OpponentView(
                    game: game,
                    seat: panel.seat,
                    mySeat: mySeat,
                    showPile: panel.showPile,
                    compact: opponentSeats.count > 1,
                    isBot: online?.seatIsBot[panel.seat] ?? false,
                    offline: offline,
                    onReplaceWithBot: offline && online?.isHost == true ? { session.replaceWithBot(seat: panel.seat) } : nil
                )
            }
        }
    }

    // MARK: - Table

    private func tableArea(_ metrics: Metrics) -> some View {
        VStack(spacing: 10) {
            if let coach = session.coach {
                Text(coach.text)
                    .font(.callout)
                    .multilineTextAlignment(.center)
                    .padding(12)
                    .frame(maxWidth: .infinity)
                    .background(Theme.panelStrong, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Theme.accent.opacity(0.6)))
                    .id(coach.text)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            } else {
                Text(session.message ?? (game.isTeamGame ? "Partners sit opposite each other." : " "))
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
                    .frame(minHeight: 34)
                    .contentTransition(.opacity)
            }

            ZStack {
                FlowLayout(spacing: metrics.tableSpacing) {
                    ForEach(game.table) { card in
                        let highlighted = highlightedIDs.contains(card.id)
                        CardView(card: card, width: metrics.tableCard)
                            .cardState(
                                width: metrics.tableCard,
                                highlighted: highlighted,
                                focused: focusedIDs.contains(card.id),
                                dimmed: selected != nil && !options.isEmpty && !highlighted,
                                coached: coachIDs.contains(card.id) && selected == nil
                            )
                            .matchedGeometryEffect(id: card.id, in: cardSpace)
                            .transition(.scale(scale: 0.5).combined(with: .opacity))
                            .onTapGesture { if highlighted { tapTableCard(card) } }
                            .accessibilityAddTraits(highlighted ? .isButton : [])
                    }
                }
                if game.table.isEmpty && session.staged == nil {
                    Text("The table is empty")
                        .font(.subheadline)
                        .foregroundStyle(Theme.muted)
                }
                if let staged = session.staged {
                    VStack(spacing: 6) {
                        CardView(card: staged.card, width: metrics.tableCard)
                            .matchedGeometryEffect(id: staged.card.id, in: cardSpace)
                            .shadow(color: .black.opacity(0.4), radius: 14, y: 8)
                        Text("\(game.seatName(staged.seat, mySeat: mySeat)) \(staged.captureIds.isEmpty ? "plays" : "captures…")")
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 10).padding(.vertical, 4)
                            .background(Theme.panelStrong, in: Capsule())
                    }
                    .transition(.asymmetric(insertion: .move(edge: .top).combined(with: .opacity), removal: .opacity))
                    .zIndex(1)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .padding(12)
            .background(Color.black.opacity(0.12), in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).strokeBorder(Color.white.opacity(0.05)))
        }
    }

    // MARK: - Action bar

    @ViewBuilder private var actionBar: some View {
        VStack(spacing: 8) {
            if isSpectator && game.phase == .playing {
                actionText(Text("You're watching · \(game.seatName(game.currentPlayer, mySeat: mySeat)) to play"))
            } else if game.phase == .playing && game.currentPlayer != mySeat {
                let partner = game.players[game.currentPlayer].side == mySide ? " (your partner)" : ""
                actionText(Text("\(game.seatName(game.currentPlayer, mySeat: mySeat))\(partner) is playing…"))
            } else if myTurn, selected == nil {
                actionText(capturableIDs.isEmpty
                    ? Text("**Your turn.** Tap a card to see what it can take.")
                    : Text("**Your turn.** Tap a card to see what it can take. \(Text(Image(systemName: "circle.fill")).foregroundStyle(Theme.capture)) marks cards that can capture."))
            } else if let selected, options.isEmpty {
                actionText(Text("\(selected.shortLabel) can't take anything, so it goes on the table."))
                Button("Place on table") { play(selected, capture: []) }
                    .buttonStyle(PrimaryButtonStyle())
                    .frame(maxWidth: 280)
            } else if let selected {
                if visibleOptions.count > 1 {
                    actionText(Text("Choose what to take:"))
                } else if hints, options.count == 1, options[0].count == 1, game.table.count > 1 {
                    actionText(Text("Same value — a match always comes first.").foregroundStyle(Theme.capture))
                }
                optionButtons(for: selected)
                if filter != nil {
                    Button("Show all options") { filter = nil }
                        .font(.footnote.weight(.semibold))
                        .buttonStyle(.plain)
                        .foregroundStyle(Theme.accent)
                }
            }
        }
        .frame(maxWidth: .infinity)
    }

    private func actionText(_ text: Text) -> some View {
        text
            .font(.subheadline)
            .foregroundStyle(Theme.text.opacity(0.9))
            .multilineTextAlignment(.center)
    }

    private func optionButtons(for card: Card) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(visibleOptions, id: \.self) { option in
                    let sweeps = option.count == game.table.count && !game.isLastPlay
                    let label = HStack(spacing: 6) {
                        Text("Take")
                        ForEach(Array(option.enumerated()), id: \.element.id) { index, taken in
                            if index > 0 { Text("+").foregroundStyle(.secondary) }
                            HStack(spacing: 2) {
                                Text("\(taken.rank)")
                                SuitIcon(suit: taken.suit).frame(width: 15)
                            }
                        }
                        if sweeps {
                            Text("Scopa!")
                                .font(.caption.weight(.heavy))
                                .padding(.horizontal, 6).padding(.vertical, 2)
                                .background(Theme.capture, in: Capsule())
                                .foregroundStyle(Theme.accentInk)
                        }
                    }
                    if visibleOptions.count == 1 {
                        Button { play(card, capture: option) } label: { label }
                            .buttonStyle(PrimaryButtonStyle())
                    } else {
                        Button { play(card, capture: option) } label: { label }
                            .buttonStyle(SecondaryButtonStyle(fullWidth: false))
                    }
                }
            }
            .padding(.horizontal, 4)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
    }

    // MARK: - My hand

    private func myArea(_ metrics: Metrics) -> some View {
        HStack(alignment: .bottom, spacing: 8) {
            CapturePileView(side: game.sides[mySide], label: "Your captures")
                .frame(width: 56)
            Spacer(minLength: 0)
            HStack(spacing: -metrics.handCard * 0.08) {
                ForEach(Array(hand.enumerated()), id: \.element.id) { index, card in
                    let isSelected = card.id == selectedID && myTurn
                    let tilt = (Double(index) - Double(hand.count - 1) / 2) * 3
                    CardView(card: card, width: metrics.handCard, canCapture: capturableIDs.contains(card.id))
                        .cardState(
                            width: metrics.handCard,
                            selected: isSelected,
                            dimmed: !myTurn,
                            coached: coachIDs.contains(card.id) && !isSelected
                        )
                        .rotationEffect(.degrees(isSelected ? 0 : tilt), anchor: .bottom)
                        .matchedGeometryEffect(id: card.id, in: cardSpace)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                        .zIndex(isSelected ? 1 : 0)
                        .onTapGesture { tapHandCard(card) }
                        .accessibilityAddTraits(.isButton)
                        .accessibilityHint(myTurn ? "Tap to choose, tap again to play" : "")
                }
            }
            .padding(.top, 22) // room for the lifted selected card
            Spacer(minLength: 0)
            VStack(spacing: 4) {
                Text(String((me?.name ?? "Y").prefix(1)).uppercased())
                    .font(.headline)
                    .foregroundStyle(Theme.accentInk)
                    .frame(width: 40, height: 40)
                    .background(Theme.accent.gradient, in: Circle())
                    .overlay(Circle().strokeBorder(Theme.accent, lineWidth: isMyTurnNow ? 3 : 0).padding(-4))
                Text(game.dealer == mySeat ? "You · dealer" : "You")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(isMyTurnNow ? Theme.accent : Theme.muted)
                    .lineLimit(1)
                    .fixedSize()
            }
            .frame(width: 56)
        }
        .sensoryFeedback(.impact(weight: .light), trigger: hand.count) { old, new in haptics && new > old }
    }

    // MARK: - Scopa banner

    @ViewBuilder private var scopaBanner: some View {
        if let banner {
            VStack(spacing: 4) {
                Text("Scopa!")
                    .font(Theme.display(64))
                    .foregroundStyle(LinearGradient(colors: [Color(hex: 0xFFE08A), Theme.accent], startPoint: .top, endPoint: .bottom))
                    .shadow(color: .black.opacity(0.5), radius: 10, y: 4)
                Text(banner.seat == mySeat ? "You swept the table!" : "\(game.seatName(banner.seat, mySeat: mySeat)) swept the table")
                    .font(.headline)
            }
            .padding(40)
            .background(RadialGradient(colors: [.black.opacity(0.55), .clear], center: .center, startRadius: 10, endRadius: 200))
            .transition(.scale(scale: 0.4).combined(with: .opacity))
            .allowsHitTesting(false)
            .task(id: banner.id) {
                try? await Task.sleep(for: .milliseconds(1500))
                withAnimation(.easeOut(duration: 0.3)) { self.banner = nil }
            }
        }
    }

    // MARK: - Actions

    private func tapHandCard(_ card: Card) {
        guard myTurn else { return }
        if selectedID != card.id {
            selectedID = card.id
            filter = nil
            return
        }
        // Second tap on the same card confirms when there's no choice left to make.
        if findCaptures(card, table: game.table).isEmpty {
            play(card, capture: [])
        } else if visibleOptions.count == 1 {
            play(card, capture: visibleOptions[0])
        }
    }

    private func tapTableCard(_ card: Card) {
        guard let selected else { return }
        let containing = visibleOptions.filter { $0.contains { $0.id == card.id } }
        if containing.count == 1 {
            play(selected, capture: containing[0])
        } else {
            filter = .card(card.id)
        }
    }

    private func play(_ card: Card, capture: [Card]) {
        session.play(cardId: card.id, captureIds: capture.map(\.id))
        if session.online != nil { awaitingUpdate = true }
        selectedID = nil
        filter = nil
    }

    private func showHint() {
        guard myTurn, let move = game.suggestedMove() else { return }
        selectedID = move.cardId
        filter = move.captureIds.isEmpty ? nil : .option(Set(move.captureIds))
    }

    /// Keyboard (Mac, iPad): 1–3 pick a card (press again to play), Return confirms, Escape cancels.
    private func handleKey(_ press: KeyPress) -> KeyPress.Result {
        guard myTurn else { return .ignored }
        if let digit = Int(press.characters), (1...hand.count).contains(digit) {
            tapHandCard(hand[digit - 1])
            return .handled
        }
        switch press.key {
        case .escape:
            selectedID = nil
            filter = nil
            return .handled
        case .return:
            guard let selected else { return .ignored }
            if options.isEmpty { play(selected, capture: []) }
            else if visibleOptions.count == 1 { play(selected, capture: visibleOptions[0]) }
            return .handled
        default:
            return .ignored
        }
    }

    private func playSounds(old: PlayerView, new: PlayerView) {
        if let play = new.lastPlay, play != old.lastPlay, !play.scopa {
            SoundEffects.shared.play(play.captured.isEmpty ? .place : .capture(big: play.captured.count > 1))
        }
        if new.round != old.round || new.deckCount < old.deckCount {
            Task {
                try? await Task.sleep(for: .milliseconds(280))
                SoundEffects.shared.play(.deal)
            }
        }
    }
}

// MARK: - Sizing

/// Card sizes that fit the window: phones get compact cards, Macs and iPads larger ones.
private struct Metrics {
    let handCard: CGFloat
    let tableCard: CGFloat
    let tableSpacing: CGFloat
    let spacing: CGFloat

    init(size: CGSize) {
        let width = min(size.width, 780)
        let short = size.height < 700
        handCard = min(short ? 84 : 112, width * (short ? 0.18 : 0.21))
        tableCard = min(short ? 70 : 92, width * (short ? 0.14 : 0.16))
        tableSpacing = tableCard * 0.14
        spacing = short ? 6 : 10
    }
}

// MARK: - Card highlight states

private struct CardStateModifier: ViewModifier {
    var width: CGFloat
    var selected = false
    var highlighted = false
    var focused = false
    var dimmed = false
    var coached = false
    @State private var pulse = false

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: width * 0.11, style: .continuous)
        let ring: Color? = selected ? Theme.accent : focused ? Theme.focus : highlighted ? Theme.capture : coached ? Theme.accent : nil
        content
            .overlay {
                if let ring {
                    shape.strokeBorder(ring, lineWidth: focused ? 4 : 3)
                        .shadow(color: ring.opacity(0.7), radius: focused ? 12 : 8)
                }
            }
            .shadow(color: coached ? Theme.accent.opacity(pulse ? 0.9 : 0.2) : .clear, radius: 14)
            .brightness(dimmed ? -0.22 : 0)
            .saturation(dimmed ? 0.7 : 1)
            .offset(y: selected ? -20 : focused ? -6 : 0)
            .onChange(of: coached, initial: true) { _, isCoached in
                guard isCoached else { return }
                withAnimation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) { pulse.toggle() }
            }
    }
}

private extension View {
    func cardState(width: CGFloat, selected: Bool = false, highlighted: Bool = false, focused: Bool = false, dimmed: Bool = false, coached: Bool = false) -> some View {
        modifier(CardStateModifier(width: width, selected: selected, highlighted: highlighted, focused: focused, dimmed: dimmed, coached: coached))
    }
}

#Preview("Game vs computer") {
    @Previewable @State var game = LocalGame(settings: LocalGame.Settings(playerCount: 3))
    GameView(game: game.view, session: game, onLeave: {}, onPlayAgain: {})
        .foregroundStyle(Theme.text)
        .preferredColorScheme(.dark)
}

#Preview("Tutorial") {
    @Previewable @State var tutorial = TutorialGame(playerName: "", onFinish: {})
    GameView(game: tutorial.view, session: tutorial, onLeave: {}, onPlayAgain: {})
        .foregroundStyle(Theme.text)
        .preferredColorScheme(.dark)
}
