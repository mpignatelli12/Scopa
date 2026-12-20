import SwiftUI

/// Create a room for friends, or join one with its 4-letter code.
struct FriendsView: View {
    var onBack: () -> Void
    var onOpenRoom: (String) -> Void

    @AppStorage(PrefKey.playerName) private var playerName = ""
    @State private var playerCount = 2
    @State private var targetScore = 11
    @State private var creating = false
    @State private var joinCode = ""
    @State private var preview: Preview = .none
    @State private var error: String?

    private enum Preview: Equatable {
        case none, loading, notFound, found(RoomInfo), failed(String)
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                HStack {
                    Button(action: onBack) {
                        Image(systemName: "chevron.left").font(.headline).frame(width: 30, height: 30)
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("Back")
                    Spacer()
                }
                Text("Play with friends")
                    .font(Theme.display(36))
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text("Everyone plays on their own phone, tablet or computer — in this app or any web browser.")
                    .foregroundStyle(Theme.muted)
                    .frame(maxWidth: .infinity, alignment: .leading)

                VStack(spacing: 8) {
                    FieldLabel("Your name")
                    TextField("Player", text: $playerName)
                        .textFieldStyle(.plain)
                        .padding(14)
                        .background(Color.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }

                createCard
                joinCard

                if let error {
                    Text(error).font(.callout).foregroundStyle(Theme.danger)
                }
            }
            .padding(20)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .foregroundStyle(Theme.text)
        .task(id: RoomCode.normalize(joinCode)) {
            await lookUpRoom()
        }
    }

    private var createCard: some View {
        VStack(spacing: 14) {
            Text("Start a new room").font(.title3.weight(.semibold)).frame(maxWidth: .infinity, alignment: .leading)
            ChoicePicker(options: [
                .init(value: 2, title: "1 vs 1"),
                .init(value: 3, title: "3 players"),
                .init(value: 4, title: "2 vs 2", subtitle: "teams"),
            ], selection: $playerCount)
            ChoicePicker(options: [
                .init(value: 11, title: "To 11", subtitle: "classic"),
                .init(value: 21, title: "To 21", subtitle: "long"),
            ], selection: $targetScore)
            Button {
                Task { await createRoom() }
            } label: {
                if creating { ProgressView().tint(Theme.accentInk) } else { Text("Create a room") }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(creating)
        }
        .panel(cornerRadius: 24, padding: 18)
    }

    private var joinCard: some View {
        VStack(spacing: 12) {
            Text("Join a friend").font(.title3.weight(.semibold)).frame(maxWidth: .infinity, alignment: .leading)
            TextField("Room code", text: $joinCode)
                .font(.system(size: 30, weight: .bold, design: .monospaced))
                .multilineTextAlignment(.center)
                .textFieldStyle(.plain)
                .autocorrectionDisabled()
                #if os(iOS)
                .textInputAutocapitalization(.characters)
                #endif
                .padding(12)
                .background(Color.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .onChange(of: joinCode) { _, value in
                    let cleaned = String(value.uppercased().filter { $0.isLetter || $0.isNumber }.prefix(RoomCode.length))
                    if cleaned != value { joinCode = cleaned }
                }
                .onSubmit(join)

            Group {
                switch preview {
                case .none:
                    Text("Ask the host for their 4-letter code.")
                case .loading:
                    ProgressView().controlSize(.small)
                case .notFound:
                    Text("No room with that code. Check the letters and try again.").foregroundStyle(Theme.danger)
                case .failed(let message):
                    Text(message).foregroundStyle(Theme.danger)
                case .found(let info):
                    Text(describe(info))
                }
            }
            .font(.callout)
            .foregroundStyle(Theme.muted)
            .multilineTextAlignment(.center)
            .frame(minHeight: 22)

            Button("Join room", action: join)
                .buttonStyle(PrimaryButtonStyle())
                .disabled(!canJoin)
        }
        .panel(cornerRadius: 24, padding: 18)
    }

    private var canJoin: Bool {
        if case .found = preview { return true }
        return false
    }

    private func describe(_ info: RoomInfo) -> String {
        let names = info.players.map { $0.isBot ? "\($0.name) 🤖" : $0.name }.joined(separator: ", ")
        let size = info.settings.playerCount == 4 ? "2 vs 2" : "\(info.settings.playerCount) players"
        if info.status == .playing {
            return "Room \(info.code) · \(size) · game in progress — you can watch\(names.isEmpty ? "" : " (\(names))")"
        }
        let seats = info.openSeats == 1 ? "1 open seat" : "\(info.openSeats) open seats"
        return "Room \(info.code) · \(size) · \(seats)\(names.isEmpty ? "" : " · with \(names)")"
    }

    private func lookUpRoom() async {
        guard let code = RoomCode.normalize(joinCode) else {
            preview = .none
            return
        }
        preview = .loading
        do {
            let info = try await ServerAPI.roomInfo(code: code)
            guard !Task.isCancelled else { return }
            preview = info.map(Preview.found) ?? .notFound
        } catch {
            preview = .failed(error.localizedDescription)
        }
    }

    private func join() {
        guard canJoin, let code = RoomCode.normalize(joinCode) else { return }
        onOpenRoom(code)
    }

    private func createRoom() async {
        creating = true
        error = nil
        defer { creating = false }
        do {
            let settings = RoomSettings(playerCount: playerCount, targetScore: targetScore, botDifficulty: .normal)
            let code = try await ServerAPI.createRoom(name: playerName.isEmpty ? "Player" : playerName, settings: settings)
            onOpenRoom(code)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

#Preview("Play with friends") {
    FriendsView(onBack: {}, onOpenRoom: { _ in })
        .background(FeltBackground())
        .preferredColorScheme(.dark)
}
