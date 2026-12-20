import SwiftUI

/// An online room: the lobby before the game starts, then the shared game board.
struct RoomScreen: View {
    let room: OnlineRoom
    var onLeave: () -> Void

    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        Group {
            if let reason = room.closedReason {
                closed(reason)
            } else if let roomView = room.room {
                if roomView.status == .playing, let game = room.game {
                    GameView(game: game, session: room, onLeave: leave, onPlayAgain: room.rematch)
                } else {
                    LobbyView(room: room, roomView: roomView, onLeave: leave)
                }
            } else {
                VStack(spacing: 14) {
                    ProgressView().controlSize(.large)
                    Text("Joining room \(room.code)…").foregroundStyle(Theme.muted)
                    Button("Cancel", action: leave).buttonStyle(SecondaryButtonStyle(fullWidth: false))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .foregroundStyle(Theme.text)
        .overlay(alignment: .top) { notice }
        .onAppear { room.connect() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { room.reconnectIfNeeded() }
        }
    }

    private func leave() {
        room.leave()
        onLeave()
    }

    private func closed(_ reason: String) -> some View {
        VStack(spacing: 16) {
            Text("🚪").font(.system(size: 54))
            Text(reason).font(.headline).multilineTextAlignment(.center)
            Button("Back to home", action: onLeave).buttonStyle(PrimaryButtonStyle()).frame(maxWidth: 260)
        }
        .padding(30)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    @ViewBuilder private var notice: some View {
        if let text = room.notice {
            Text(text)
                .font(.subheadline.weight(.semibold))
                .padding(.horizontal, 16).padding(.vertical, 10)
                .glassEffect()
                .padding(.top, 8)
                .transition(.move(edge: .top).combined(with: .opacity))
                .task(id: text) {
                    try? await Task.sleep(for: .seconds(3))
                    withAnimation { room.notice = nil }
                }
        }
    }
}

/// Waiting room: share the code, pick seats, add computers, and start.
struct LobbyView: View {
    let room: OnlineRoom
    let roomView: RoomView
    var onLeave: () -> Void

    @State private var copied = false

    private var isHost: Bool { roomView.youAreHost }
    private var allSeated: Bool { roomView.seats.allSatisfy { $0 != nil } }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                HStack {
                    Button(action: onLeave) {
                        Image(systemName: "chevron.left").font(.headline).frame(width: 30, height: 30)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("Leave room")
                    Spacer()
                }

                VStack(spacing: 6) {
                    Text("Room code").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.muted)
                    Text(roomView.code)
                        .font(.system(size: 56, weight: .heavy, design: .monospaced))
                        .tracking(10)
                        .foregroundStyle(Theme.accent)
                        .textSelection(.enabled)
                    HStack(spacing: 10) {
                        ShareLink(
                            item: ServerAPI.inviteURL(code: roomView.code),
                            subject: Text("Play Scopa with me"),
                            message: Text("Join my Scopa game! Open the link, or enter code \(roomView.code) in the app.")
                        ) {
                            Label("Invite", systemImage: "square.and.arrow.up")
                        }
                        .buttonStyle(.glass)
                        Button(copied ? "Copied!" : "Copy code", systemImage: copied ? "checkmark" : "doc.on.doc") {
                            copyCode()
                        }
                        .buttonStyle(.glass)
                    }
                    .font(.subheadline.weight(.semibold))
                }

                seats

                if isHost {
                    hostSettings
                }

                if isHost {
                    Button("Start game") { room.start() }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(!allSeated)
                    if !allSeated {
                        Text("Waiting for friends — or add computer players to fill the empty seats.")
                            .font(.footnote)
                            .foregroundStyle(Theme.muted)
                            .multilineTextAlignment(.center)
                    }
                } else {
                    HStack(spacing: 8) {
                        ProgressView().controlSize(.small)
                        Text(roomView.yourSeat == nil ? "Pick a seat — the host will start soon." : "Waiting for the host to start…")
                            .foregroundStyle(Theme.muted)
                    }
                }
                if roomView.spectators > 0 {
                    Text("\(roomView.spectators) watching").font(.footnote).foregroundStyle(Theme.muted)
                }
            }
            .padding(20)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .animation(.snappy, value: roomView)
    }

    @ViewBuilder private var seats: some View {
        if roomView.seats.count == 4 {
            // Partners sit opposite: seats 0 + 2 against 1 + 3.
            VStack(spacing: 12) {
                ForEach([0, 1], id: \.self) { team in
                    VStack(spacing: 8) {
                        Text("Team \(team + 1)").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.muted)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        SeatRow(seat: team, record: roomView.seats[team], roomView: roomView, room: room)
                        SeatRow(seat: team + 2, record: roomView.seats[team + 2], roomView: roomView, room: room)
                    }
                    .panel(cornerRadius: 20, padding: 12)
                }
            }
        } else {
            VStack(spacing: 8) {
                ForEach(roomView.seats.indices, id: \.self) { seat in
                    SeatRow(seat: seat, record: roomView.seats[seat], roomView: roomView, room: room)
                }
            }
            .panel(cornerRadius: 20, padding: 12)
        }
    }

    private var hostSettings: some View {
        VStack(spacing: 10) {
            FieldLabel("Game settings")
            ChoicePicker(options: [
                .init(value: 2, title: "1 vs 1"),
                .init(value: 3, title: "3 players"),
                .init(value: 4, title: "2 vs 2", subtitle: "teams"),
            ], selection: settingBinding(\.playerCount))
            ChoicePicker(options: [
                .init(value: 11, title: "To 11"),
                .init(value: 16, title: "To 16"),
                .init(value: 21, title: "To 21"),
            ], selection: settingBinding(\.targetScore))
            ChoicePicker(options: [
                .init(value: Difficulty.easy, title: "Relaxed", subtitle: "computers"),
                .init(value: Difficulty.normal, title: "Clever", subtitle: "computers"),
            ], selection: settingBinding(\.botDifficulty))
        }
    }

    /// Settings live on the server: changing one sends it, and the room view updates when the server agrees.
    private func settingBinding<Value>(_ keyPath: WritableKeyPath<RoomSettings, Value>) -> Binding<Value> {
        Binding(
            get: { roomView.settings[keyPath: keyPath] },
            set: { value in
                var settings = roomView.settings
                settings[keyPath: keyPath] = value
                room.update(settings)
            }
        )
    }

    private func copyCode() {
        #if os(iOS)
        UIPasteboard.general.string = roomView.code
        #elseif os(macOS)
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(roomView.code, forType: .string)
        #endif
        copied = true
        Task {
            try? await Task.sleep(for: .seconds(2))
            copied = false
        }
    }
}

/// One seat in the lobby, with the actions that make sense for it.
private struct SeatRow: View {
    let seat: Int
    let record: SeatView?
    let roomView: RoomView
    let room: OnlineRoom

    var body: some View {
        HStack(spacing: 12) {
            Text(record.map { $0.isBot ? "🤖" : String($0.name.prefix(1)).uppercased() } ?? "")
                .font(.headline)
                .frame(width: 38, height: 38)
                .background(record == nil ? Color.clear : record?.isYou == true ? Theme.accent.opacity(0.85) : Theme.suit(.cups).opacity(0.8), in: Circle())
                .overlay(Circle().strokeBorder(Theme.panelBorder, style: StrokeStyle(lineWidth: 1.5, dash: record == nil ? [4, 3] : [])))
            VStack(alignment: .leading, spacing: 2) {
                Text(record.map { $0.isYou ? "\($0.name) (you)" : $0.name } ?? "Open seat")
                    .font(.headline)
                    .foregroundStyle(record == nil ? Theme.muted : Theme.text)
                Text(status).font(.caption).foregroundStyle(Theme.muted)
            }
            Spacer(minLength: 4)
            actions
        }
        .padding(.vertical, 4)
    }

    private var status: String {
        guard let record else { return "Seat \(seat + 1)" }
        var parts: [String] = []
        if record.isHost { parts.append("Host") }
        if record.isBot { parts.append("Computer") }
        if !record.isBot && !record.connected { parts.append("Offline") }
        return parts.isEmpty ? "Ready" : parts.joined(separator: " · ")
    }

    @ViewBuilder private var actions: some View {
        if let record {
            if record.isYou && !roomView.youAreHost {
                Button("Leave seat") { room.clearSeat(seat) }.buttonStyle(.glass).font(.caption.weight(.semibold))
            } else if roomView.youAreHost && !record.isYou {
                Button("Remove") { room.clearSeat(seat) }.buttonStyle(.glass).font(.caption.weight(.semibold))
            }
        } else {
            HStack(spacing: 6) {
                if roomView.yourSeat != seat {
                    Button("Sit here") { room.takeSeat(seat) }.buttonStyle(.glass)
                }
                if roomView.youAreHost {
                    Button("🤖 Add") { room.addBot(seat) }.buttonStyle(.glass)
                        .accessibilityLabel("Add a computer player")
                }
            }
            .font(.caption.weight(.semibold))
        }
    }
}

#Preview("Lobby (2 vs 2)") {
    LobbyView(
        room: OnlineRoom(code: "QX7P", playerName: "Ann"),
        roomView: RoomView(
            code: "QX7P",
            status: .lobby,
            settings: RoomSettings(playerCount: 4),
            seats: [
                SeatView(seat: 0, name: "Ann", isBot: false, connected: true, isHost: true, isYou: true),
                nil,
                SeatView(seat: 2, name: "Marco", isBot: true, connected: true, isHost: false, isYou: false),
                SeatView(seat: 3, name: "Ben", isBot: false, connected: false, isHost: false, isYou: false),
            ],
            yourSeat: 0,
            youAreHost: true,
            spectators: 0
        ),
        onLeave: {}
    )
    .background(FeltBackground())
    .foregroundStyle(Theme.text)
    .preferredColorScheme(.dark)
}
