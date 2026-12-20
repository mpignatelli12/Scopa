import SwiftUI

/// Colors and styles shared with the web app (see web/client/src/styles.css),
/// so Scopa looks the same in the browser and on iPhone/Mac.
enum Theme {
    static let feltLight = Color(hex: 0x17654F)
    static let felt = Color(hex: 0x0E4A3A)
    static let feltDark = Color(hex: 0x072A21)
    static let background = Color(hex: 0x061F19)

    static let text = Color(hex: 0xF5F1E6)
    static let muted = Color(hex: 0xF5F1E6, opacity: 0.66)
    static let panel = Color.white.opacity(0.07)
    static let panelStrong = Color(hex: 0x0A1E19, opacity: 0.94)
    static let panelBorder = Color.white.opacity(0.12)

    /// Gold: primary actions and your selection.
    static let accent = Color(hex: 0xF4C255)
    static let accentInk = Color(hex: 0x2B1D00)
    /// Mint: things you can capture.
    static let capture = Color(hex: 0x63E6A5)
    static let focus = Color(hex: 0xFFD56B)
    static let danger = Color(hex: 0xFF8A7A)

    static let cardFace = Color(hex: 0xFFFAF0)
    static let cardInk = Color(hex: 0x22252B)

    /// A "four-color deck": each suit has its own color so cards read at a glance.
    static func suit(_ suit: Suit) -> Color {
        switch suit {
        case .coins: Color(hex: 0xD39A12)
        case .cups: Color(hex: 0xC9423A)
        case .swords: Color(hex: 0x2D6CB5)
        case .clubs: Color(hex: 0x2C8A4B)
        }
    }

    /// The serif used for titles and card ranks.
    static func display(_ size: CGFloat, weight: Font.Weight = .bold) -> Font {
        .system(size: size, weight: weight, design: .serif)
    }
}

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }
}

/// The green felt behind every screen.
struct FeltBackground: View {
    var body: some View {
        RadialGradient(
            colors: [Theme.feltLight, Theme.felt, Theme.feltDark],
            center: UnitPoint(x: 0.5, y: 0.3),
            startRadius: 0,
            endRadius: 900
        )
        .ignoresSafeArea()
    }
}

/// Gold capsule for the main action on a screen.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(Theme.accentInk)
            .padding(.vertical, 14)
            .padding(.horizontal, 22)
            .frame(maxWidth: .infinity)
            .background(Theme.accent.gradient, in: Capsule())
            .shadow(color: Theme.accent.opacity(isEnabled ? 0.35 : 0), radius: 12, y: 4)
            .opacity(isEnabled ? 1 : 0.45)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// Quiet outlined capsule for secondary actions.
struct SecondaryButtonStyle: ButtonStyle {
    var fullWidth = true
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(Theme.text)
            .padding(.vertical, 13)
            .padding(.horizontal, 20)
            .frame(maxWidth: fullWidth ? .infinity : nil)
            .background(Theme.panel, in: Capsule())
            .overlay(Capsule().strokeBorder(Theme.panelBorder))
            .opacity(isEnabled ? 1 : 0.45)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

extension View {
    /// A translucent rounded panel, like the web app's cards and sheets.
    func panel(cornerRadius: CGFloat = 18, padding: CGFloat = 16) -> some View {
        self
            .padding(padding)
            .background(Theme.panel, in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous).strokeBorder(Theme.panelBorder))
    }
}

/// A row of mutually exclusive choices (players, difficulty, target score).
struct ChoicePicker<Value: Hashable>: View {
    struct Option {
        var value: Value
        var title: String
        var subtitle: String? = nil
    }

    let options: [Option]
    @Binding var selection: Value
    @Namespace private var namespace

    var body: some View {
        HStack(spacing: 4) {
            ForEach(options, id: \.value) { option in
                let isSelected = option.value == selection
                Button {
                    withAnimation(.snappy(duration: 0.25)) { selection = option.value }
                } label: {
                    VStack(spacing: 1) {
                        Text(option.title).font(.headline)
                        if let subtitle = option.subtitle {
                            Text(subtitle).font(.caption2).foregroundStyle(Theme.muted)
                        }
                    }
                    .foregroundStyle(isSelected ? Theme.text : Theme.muted)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .padding(.vertical, 4)
                    .background {
                        if isSelected {
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .fill(Color.white.opacity(0.14))
                                .matchedGeometryEffect(id: "selection", in: namespace)
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(isSelected ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Color.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
        .sensoryFeedback(.selection, trigger: selection)
    }
}

/// Small uppercase label above a group of controls.
struct FieldLabel: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Theme.muted)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}
