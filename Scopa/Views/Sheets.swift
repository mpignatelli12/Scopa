import SwiftUI

/// The rules, short and friendly, with card examples.
struct RulesView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    section("The goal") {
                        Text("Capture cards from the table. At the end of each round you earn points for what you captured. First to 11 points wins.")
                    }
                    section("The deck") {
                        Text("40 cards in four Italian suits — \(suitName(.coins)) (coins), \(suitName(.cups)) (cups), \(suitName(.swords)) (swords) and \(suitName(.clubs)) (clubs). Cards are worth 1–7, and the face cards are Fante = 8, Cavallo = 9, Re = 10.")
                    }
                    section("Your turn") {
                        Text("Play one card from your hand. Then one of three things happens:")
                        step(1, "**Match.** If a table card has the same value, you take it.", example: [Card(.cups, 5), Card(.swords, 5)], caption: "Your 5 takes the 5.")
                        step(2, "**Add up.** Otherwise you can take several table cards that add up to your card.", example: [Card(.clubs, 7), Card(.coins, 3), Card(.cups, 4)], caption: "Your 7 takes 3 + 4.")
                        step(3, "**Place it.** If nothing matches, your card stays on the table.")
                        Text("A match always comes first: if there's a 5 on the table, your 5 must take it, even if 2 + 3 is also there. Don't worry — the game only lets you make legal moves and lights up what each card can take.")
                            .font(.callout)
                            .padding(12)
                            .background(Theme.capture.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
                    }
                    section("Scopa!") {
                        Text("Capture *every* card on the table and you score a **scopa** (“sweep”) — an instant point. (Not on the very last card of the round.)")
                    }
                    section("End of the round") {
                        Text("Hands are refilled with 3 cards until the deck runs out. Whatever is left on the table goes to the last player who captured. Then points are counted:")
                        VStack(alignment: .leading, spacing: 8) {
                            bullet("**Cards** — most cards captured: 1 point")
                            bullet("**Denari** — most coin cards: 1 point")
                            HStack(spacing: 10) {
                                bullet("**Settebello** — the 7 of coins: 1 point")
                                CardView(card: Card(.coins, 7), width: 34, compact: true)
                            }
                            bullet("**Primiera** — the best set of 7s, 6s and aces (one per suit): 1 point")
                            bullet("**Scope** — 1 point for each sweep")
                        }
                        Text("A tie in any category scores nothing.")
                    }
                    section("Playing with 4") {
                        Text("Partners sit opposite each other and share their captures and points.")
                    }
                }
                .padding(20)
                .frame(maxWidth: 640, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            .foregroundStyle(Theme.text)
            .background(FeltBackground())
            .navigationTitle("How to play")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        #if os(macOS)
        .frame(minWidth: 480, minHeight: 600)
        #endif
    }

    private func suitName(_ suit: Suit) -> Text {
        Text(suit.italianName).bold().foregroundStyle(Theme.suit(suit))
    }

    private func section(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(Theme.display(22))
            content()
        }
    }

    private func step(_ number: Int, _ text: LocalizedStringKey, example: [Card] = [], caption: String = "") -> some View {
        HStack(alignment: .top, spacing: 10) {
            Text("\(number)")
                .font(.headline)
                .foregroundStyle(Theme.accentInk)
                .frame(width: 26, height: 26)
                .background(Theme.accent, in: Circle())
            VStack(alignment: .leading, spacing: 8) {
                Text(text)
                if !example.isEmpty {
                    HStack(spacing: 6) {
                        ForEach(example) { CardView(card: $0, width: 34, compact: true) }
                        Text(caption).font(.caption).foregroundStyle(Theme.muted).padding(.leading, 4)
                    }
                }
            }
        }
    }

    private func bullet(_ text: LocalizedStringKey) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text("•").foregroundStyle(Theme.accent)
            Text(text)
        }
    }
}

/// Sound, haptics and hints, plus links to the rules and tutorial.
struct SettingsView: View {
    var onRules: (() -> Void)?
    var onTutorial: (() -> Void)?

    @Environment(\.dismiss) private var dismiss
    @AppStorage(PrefKey.sound) private var sound = true
    @AppStorage(PrefKey.haptics) private var haptics = true
    @AppStorage(PrefKey.hints) private var hints = true

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Toggle(isOn: $sound) {
                        Label { labelText("Sound effects", "Card sounds, captures and the scopa fanfare") } icon: { Image(systemName: "speaker.wave.2.fill") }
                    }
                    #if os(iOS)
                    Toggle(isOn: $haptics) {
                        Label { labelText("Haptics", "Gentle taps when cards are played") } icon: { Image(systemName: "hand.tap.fill") }
                    }
                    #endif
                    Toggle(isOn: $hints) {
                        Label { labelText("Beginner hints", "Green dots on cards that can capture, plus rule tips") } icon: { Image(systemName: "lightbulb.fill") }
                    }
                }
                Section {
                    if let onRules {
                        Button("How to play", systemImage: "book.fill", action: onRules)
                    }
                    if let onTutorial {
                        Button("Play the tutorial", systemImage: "graduationcap.fill", action: onTutorial)
                    }
                } footer: {
                    Text("Free to play — no ads, no accounts. Card designs and sounds are original to this app.")
                }
            }
            .formStyle(.grouped)
            .scrollContentBackground(.hidden)
            .background(FeltBackground())
            .tint(Theme.accent)
            .navigationTitle("Settings")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        #if os(macOS)
        .frame(minWidth: 420, minHeight: 380)
        #endif
    }

    private func labelText(_ title: String, _ subtitle: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
            Text(subtitle).font(.caption).foregroundStyle(.secondary)
        }
    }
}
