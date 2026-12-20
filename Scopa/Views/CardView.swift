import SwiftUI

/// Pip positions (fractions of the art area) for ranks 1–7, echoing traditional layouts.
private let pipLayouts: [Int: [(CGFloat, CGFloat)]] = [
    1: [(0.5, 0.5)],
    2: [(0.5, 0.22), (0.5, 0.78)],
    3: [(0.5, 0.18), (0.5, 0.5), (0.5, 0.82)],
    4: [(0.3, 0.25), (0.7, 0.25), (0.3, 0.75), (0.7, 0.75)],
    5: [(0.3, 0.22), (0.7, 0.22), (0.5, 0.5), (0.3, 0.78), (0.7, 0.78)],
    6: [(0.3, 0.18), (0.7, 0.18), (0.3, 0.5), (0.7, 0.5), (0.3, 0.82), (0.7, 0.82)],
    7: [(0.3, 0.16), (0.7, 0.16), (0.5, 0.34), (0.3, 0.58), (0.7, 0.58), (0.3, 0.86), (0.7, 0.86)],
]

/// The face of a card, drawn entirely in code (same design as the web app).
struct CardView: View {
    let card: Card
    var width: CGFloat
    /// Tiny cards (capture piles, rules examples) show one big suit icon instead of pips.
    var compact = false
    /// Shows a small pulsing dot meaning "this card can capture something".
    var canCapture = false

    private var height: CGFloat { width * 1.5 }

    var body: some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: width * 0.11, style: .continuous)
                .fill(LinearGradient(
                    colors: card.isSettebello
                        ? [Color(hex: 0xFFF8DD), Color(hex: 0xFFF1C2), Color(hex: 0xF5DC94)]
                        : [Color(hex: 0xFFFDF6), Theme.cardFace, Color(hex: 0xF3EAD6)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                ))

            // Corner index: rank and suit.
            VStack(spacing: width * 0.02) {
                Text("\(card.rank)")
                    .font(Theme.display(width * 0.28))
                if !compact {
                    SuitIcon(suit: card.suit).frame(width: width * 0.17)
                }
            }
            .foregroundStyle(Theme.suit(card.suit))
            .padding(.top, height * 0.05)
            .padding(.leading, width * 0.07)

            art

            if card.isSettebello {
                Text("★")
                    .font(.system(size: width * 0.16))
                    .foregroundStyle(Theme.suit(.coins))
                    .position(x: width * 0.86, y: height * 0.1)
            }
            if canCapture {
                CaptureDot(size: max(9, width * 0.13))
                    .position(x: width * 0.86, y: height * 0.9)
            }
        }
        .frame(width: width, height: height)
        .clipShape(RoundedRectangle(cornerRadius: width * 0.11, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: width * 0.11, style: .continuous).strokeBorder(.black.opacity(0.06)))
        .shadow(color: .black.opacity(0.28), radius: 7, y: 4)
        .accessibilityElement()
        .accessibilityLabel("\(card.label), \(card.rank)")
    }

    /// The middle of the card: pips for 1–7, an emblem for face cards.
    @ViewBuilder private var art: some View {
        let area = compact
            ? CGRect(x: width * 0.08, y: height * 0.34, width: width * 0.84, height: height * 0.6)
            : CGRect(x: width * 0.30, y: height * 0.12, width: width * 0.60, height: height * 0.80)
        if card.rank >= 8 {
            VStack(spacing: area.height * 0.04) {
                FaceEmblem(rank: card.rank, suit: card.suit)
                    .frame(width: area.width * (compact ? 0.7 : 0.82))
                if !compact {
                    Text(card.rankName.uppercased())
                        .font(.system(size: width * 0.1, weight: .bold))
                        .tracking(width * 0.008)
                        .foregroundStyle(Theme.cardInk.opacity(0.6))
                        .lineLimit(1)
                        .minimumScaleFactor(0.5)
                }
            }
            .frame(width: area.width, height: area.height)
            .offset(x: area.minX, y: area.minY)
        } else {
            let pips = compact ? [(CGFloat(0.5), CGFloat(0.5))] : (pipLayouts[card.rank] ?? [])
            let pipSize = (card.rank == 1 || compact) ? width * 0.46 : width * 0.2
            ForEach(pips.indices, id: \.self) { index in
                SuitIcon(suit: card.suit)
                    .frame(width: pipSize, height: pipSize)
                    .position(x: area.minX + pips[index].0 * area.width, y: area.minY + pips[index].1 * area.height)
            }
        }
    }
}

/// The back of a card (opponents' hands and the deck).
struct CardBackView: View {
    var width: CGFloat

    var body: some View {
        RoundedRectangle(cornerRadius: width * 0.11, style: .continuous)
            .fill(LinearGradient(colors: [Color(hex: 0x9B2F2A), Color(hex: 0x6E1D1C)], startPoint: .topLeading, endPoint: .bottomTrailing))
            .overlay {
                RoundedRectangle(cornerRadius: width * 0.06, style: .continuous)
                    .strokeBorder(Color(hex: 0xFFE6B4, opacity: 0.5), lineWidth: 1)
                    .background(
                        Canvas { context, size in
                            // Diagonal lattice, like the web card back.
                            var path = Path()
                            let step: CGFloat = 6
                            var x = -size.height
                            while x < size.width + size.height {
                                path.move(to: CGPoint(x: x, y: 0))
                                path.addLine(to: CGPoint(x: x + size.height, y: size.height))
                                path.move(to: CGPoint(x: x + size.height, y: 0))
                                path.addLine(to: CGPoint(x: x, y: size.height))
                                x += step
                            }
                            context.stroke(path, with: .color(Color(hex: 0xFFE6B4, opacity: 0.16)), lineWidth: 1.5)
                        }
                        .clipShape(RoundedRectangle(cornerRadius: width * 0.06, style: .continuous))
                    )
                    .overlay(
                        Text("S")
                            .font(Theme.display(width * 0.34).italic())
                            .foregroundStyle(Color(hex: 0xFFE6B4, opacity: 0.85))
                    )
                    .padding(width * 0.07)
            }
            .frame(width: width, height: width * 1.5)
            .shadow(color: .black.opacity(0.28), radius: 5, y: 3)
            .accessibilityHidden(true)
    }
}

/// Small pulsing mint dot.
struct CaptureDot: View {
    var size: CGFloat
    @State private var pulsing = false

    var body: some View {
        Circle()
            .fill(Theme.capture)
            .frame(width: size, height: size)
            .overlay(Circle().strokeBorder(.white, lineWidth: 2))
            .shadow(color: Theme.capture, radius: 5)
            .scaleEffect(pulsing ? 1.25 : 1)
            .onAppear {
                withAnimation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) { pulsing = true }
            }
            .accessibilityHidden(true)
    }
}

#Preview("Cards") {
    VStack(spacing: 20) {
        HStack {
            CardView(card: Card(.coins, 7), width: 90, canCapture: true)
            CardView(card: Card(.cups, 1), width: 90)
            CardView(card: Card(.swords, 9), width: 90)
            CardView(card: Card(.clubs, 6), width: 90)
        }
        HStack {
            CardView(card: Card(.cups, 10), width: 90)
            CardView(card: Card(.clubs, 8), width: 90)
            CardView(card: Card(.coins, 3), width: 40, compact: true)
            CardBackView(width: 60)
        }
    }
    .padding()
    .background(FeltBackground())
}
