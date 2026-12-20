import SwiftUI

/// Start screen: set up a game against the computer, or go online.
struct HomeView: View {
    var onPlay: (LocalGame.Settings) -> Void
    var onContinue: (() -> Void)?
    var onFriends: () -> Void
    var onTutorial: () -> Void

    @AppStorage(PrefKey.playerName) private var playerName = ""
    @AppStorage(PrefKey.tutorialDone) private var tutorialDone = false
    @AppStorage("scopa.home.players") private var playerCount = 2
    @AppStorage("scopa.home.difficulty") private var difficulty: Difficulty = .normal
    @AppStorage("scopa.home.target") private var targetScore = 11
    @State private var showRules = false
    @State private var showSettings = false

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                hero
                VStack(spacing: 18) {
                    if !tutorialDone {
                        tutorialInvite
                    }
                    VStack(spacing: 8) {
                        FieldLabel("Your name")
                        TextField("You", text: $playerName)
                            .textFieldStyle(.plain)
                            .padding(14)
                            .background(Color.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .submitLabel(.done)
                            #if os(iOS)
                            .textInputAutocapitalization(.words)
                            #endif
                    }
                    VStack(spacing: 8) {
                        FieldLabel("Players")
                        ChoicePicker(options: [
                            .init(value: 2, title: "1 vs 1"),
                            .init(value: 3, title: "3 players"),
                            .init(value: 4, title: "2 vs 2", subtitle: "teams"),
                        ], selection: $playerCount)
                    }
                    VStack(spacing: 8) {
                        FieldLabel("Computer")
                        ChoicePicker(options: [
                            .init(value: Difficulty.easy, title: "Relaxed"),
                            .init(value: Difficulty.normal, title: "Clever"),
                        ], selection: $difficulty)
                    }
                    VStack(spacing: 8) {
                        FieldLabel("Play to")
                        ChoicePicker(options: [
                            .init(value: 11, title: "11", subtitle: "classic"),
                            .init(value: 21, title: "21", subtitle: "long"),
                        ], selection: $targetScore)
                    }
                    Button("Play") {
                        onPlay(LocalGame.Settings(playerCount: playerCount, difficulty: difficulty, targetScore: targetScore, playerName: playerName))
                    }
                    .buttonStyle(PrimaryButtonStyle())
                    .keyboardShortcut(.defaultAction)

                    if let onContinue {
                        Button("Continue your game", systemImage: "arrow.uturn.forward", action: onContinue)
                            .buttonStyle(SecondaryButtonStyle())
                    }

                    HStack {
                        Rectangle().fill(Theme.panelBorder).frame(height: 1)
                        Text("or").font(.footnote).foregroundStyle(Theme.muted)
                        Rectangle().fill(Theme.panelBorder).frame(height: 1)
                    }
                    Button("Play with friends online", systemImage: "person.2.fill", action: onFriends)
                        .buttonStyle(SecondaryButtonStyle())
                    Button("How to play") { showRules = true }
                        .buttonStyle(.plain)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.accent)
                }
                .panel(cornerRadius: 28, padding: 20)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 30)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
        .scrollDismissesKeyboard(.interactively)
        .overlay(alignment: .topTrailing) {
            Button { showSettings = true } label: {
                Image(systemName: "gearshape.fill").frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .padding(16)
            .accessibilityLabel("Settings")
        }
        .sheet(isPresented: $showRules) { RulesView() }
        .sheet(isPresented: $showSettings) {
            SettingsView(
                onRules: {
                    showSettings = false
                    showRules = true
                },
                onTutorial: {
                    showSettings = false
                    onTutorial()
                }
            )
        }
    }

    private var hero: some View {
        VStack(spacing: 6) {
            HStack(spacing: -22) {
                let cards = [Card(.cups, 1), Card(.coins, 7), Card(.swords, 10), Card(.clubs, 3)]
                ForEach(Array(cards.enumerated()), id: \.element.id) { index, card in
                    CardView(card: card, width: 84)
                        .rotationEffect(.degrees([-14, -5, 5, 14][index]))
                        .offset(y: [10, 0, 0, 10][index])
                }
            }
            .padding(.top, 36)
            .padding(.bottom, 8)
            .accessibilityHidden(true)

            Text("Scopa")
                .font(Theme.display(64).italic())
                .foregroundStyle(LinearGradient(colors: [Color(hex: 0xFFE08A), Theme.accent, Color(hex: 0xD99A2B)], startPoint: .top, endPoint: .bottom))
                .shadow(color: .black.opacity(0.35), radius: 8, y: 4)
            Text("The classic Italian card game, made easy.")
                .font(.headline.weight(.regular))
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
        }
    }

    private var tutorialInvite: some View {
        Button(action: onTutorial) {
            HStack(spacing: 14) {
                Text("🎓").font(.system(size: 30))
                VStack(alignment: .leading, spacing: 2) {
                    Text("New to Scopa?").font(.headline)
                    Text("Learn by playing a 1-minute guided hand").font(.subheadline).foregroundStyle(Theme.muted)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
            }
            .padding(14)
            .background(Theme.accent.opacity(0.12), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Theme.accent.opacity(0.6)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

#Preview("Home") {
    HomeView(onPlay: { _ in }, onContinue: {}, onFriends: {}, onTutorial: {})
        .background(FeltBackground())
        .preferredColorScheme(.dark)
}
