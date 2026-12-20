import SwiftUI

/// Original, simplified icons inspired by the four Italian suits — the same
/// artwork as the web app's SVGs, drawn on a 24×24 grid.
struct SuitIcon: View {
    let suit: Suit

    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 24, y: size.height / 24)
            let color = Theme.suit(suit)
            switch suit {
            case .coins:
                context.fill(Path(ellipseIn: CGRect(x: 2, y: 2, width: 20, height: 20)), with: .color(color))
                context.stroke(
                    Path(ellipseIn: CGRect(x: 5.4, y: 5.4, width: 13.2, height: 13.2)),
                    with: .color(.black.opacity(0.28)),
                    lineWidth: 1.4
                )
                context.fill(polygon([(12, 7.6), (13.3, 10.7), (16.4, 12), (13.3, 13.3), (12, 16.4), (10.7, 13.3), (7.6, 12), (10.7, 10.7)]),
                             with: .color(.white.opacity(0.7)))
            case .cups:
                var bowl = Path()
                bowl.move(to: CGPoint(x: 4.5, y: 3))
                bowl.addLine(to: CGPoint(x: 19.5, y: 3))
                bowl.addCurve(to: CGPoint(x: 12, y: 12.2), control1: CGPoint(x: 19.5, y: 8.6), control2: CGPoint(x: 16.2, y: 12.2))
                bowl.addCurve(to: CGPoint(x: 4.5, y: 3), control1: CGPoint(x: 7.8, y: 12.2), control2: CGPoint(x: 4.5, y: 8.6))
                context.fill(bowl, with: .color(color))
                context.fill(Path(roundedRect: CGRect(x: 10.8, y: 11.6, width: 2.4, height: 5.6), cornerRadius: 1), with: .color(color))
                context.fill(polygon([(6.8, 21.5), (17.2, 21.5), (15.6, 17.9), (8.4, 17.9)]), with: .color(color))
                var shine = Path()
                shine.move(to: CGPoint(x: 7, y: 5))
                shine.addLine(to: CGPoint(x: 17, y: 5))
                context.stroke(shine, with: .color(.white.opacity(0.45)), style: StrokeStyle(lineWidth: 1.3, lineCap: .round))
            case .swords:
                context.fill(polygon([(12, 1.2), (14.2, 4.4), (14.2, 15.6), (9.8, 15.6), (9.8, 4.4)]), with: .color(color))
                var edge = Path()
                edge.move(to: CGPoint(x: 12, y: 3.5))
                edge.addLine(to: CGPoint(x: 12, y: 14.5))
                context.stroke(edge, with: .color(.white.opacity(0.5)), lineWidth: 0.9)
                context.fill(Path(roundedRect: CGRect(x: 6.2, y: 15.4, width: 11.6, height: 2.3), cornerRadius: 1.15), with: .color(color))
                context.fill(Path(roundedRect: CGRect(x: 10.8, y: 17.6, width: 2.4, height: 3.4), cornerRadius: 0.8), with: .color(color))
                context.fill(Path(ellipseIn: CGRect(x: 10.5, y: 20.4, width: 3, height: 3)), with: .color(color))
            case .clubs:
                // Drawn upright, then tilted like the web icon.
                context.translateBy(x: 12, y: 12)
                context.rotate(by: .degrees(-24))
                context.translateBy(x: -12, y: -12)
                var club = Path()
                club.move(to: CGPoint(x: 10.2, y: 22))
                club.addLine(to: CGPoint(x: 9.6, y: 6.5))
                club.addCurve(to: CGPoint(x: 12.3, y: 1.5), control1: CGPoint(x: 9.5, y: 3.6), control2: CGPoint(x: 10.6, y: 1.5))
                club.addCurve(to: CGPoint(x: 15, y: 6.5), control1: CGPoint(x: 14, y: 1.5), control2: CGPoint(x: 15.2, y: 3.6))
                club.addLine(to: CGPoint(x: 14, y: 22))
                club.closeSubpath()
                context.fill(club, with: .color(color))
                for (x, y, r) in [(9.3, 8.6, 1.45), (15.0, 12.4, 1.35), (9.9, 16.0, 1.2)] {
                    context.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(color))
                }
                var grain = Path()
                grain.move(to: CGPoint(x: 12.4, y: 3.5))
                grain.addLine(to: CGPoint(x: 12.4, y: 19.5))
                context.stroke(grain, with: .color(.white.opacity(0.35)), lineWidth: 0.9)
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// Simple emblems for the three face cards (Fante, Cavallo, Re), on a 48×48 grid.
struct FaceEmblem: View {
    let rank: Int
    let suit: Suit

    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 48, y: size.height / 48)
            let color = GraphicsContext.Shading.color(Theme.suit(suit))
            switch rank {
            case 10: // Re: a crown.
                context.fill(polygon([(8, 34), (6, 16), (16, 24), (24, 11), (32, 24), (42, 16), (40, 34)]), with: color)
                context.fill(Path(roundedRect: CGRect(x: 8, y: 36, width: 32, height: 5), cornerRadius: 2), with: color)
                for x in [6.0, 24.0, 42.0] {
                    let y = x == 24 ? 10.0 : 15.0
                    context.fill(Path(ellipseIn: CGRect(x: x - 2.6, y: y - 2.6, width: 5.2, height: 5.2)), with: color)
                }
            case 9: // Cavallo: a stylised horse head.
                var horse = Path()
                horse.move(to: CGPoint(x: 14, y: 42))
                horse.addCurve(to: CGPoint(x: 20, y: 27), control1: CGPoint(x: 14, y: 34), control2: CGPoint(x: 17, y: 30))
                horse.addCurve(to: CGPoint(x: 12, y: 26), control1: CGPoint(x: 17, y: 27), control2: CGPoint(x: 14, y: 28))
                horse.addCurve(to: CGPoint(x: 14, y: 20), control1: CGPoint(x: 10.5, y: 24.5), control2: CGPoint(x: 12, y: 22))
                horse.addLine(to: CGPoint(x: 22, y: 11))
                horse.addCurve(to: CGPoint(x: 28, y: 5), control1: CGPoint(x: 23, y: 8), control2: CGPoint(x: 25, y: 6))
                horse.addLine(to: CGPoint(x: 29, y: 9))
                horse.addCurve(to: CGPoint(x: 38, y: 26), control1: CGPoint(x: 34, y: 11), control2: CGPoint(x: 38, y: 17))
                horse.addCurve(to: CGPoint(x: 35, y: 42), control1: CGPoint(x: 38, y: 33), control2: CGPoint(x: 36, y: 38))
                horse.closeSubpath()
                context.fill(horse, with: color)
                context.fill(Path(ellipseIn: CGRect(x: 20.2, y: 15.2, width: 3.6, height: 3.6)), with: .color(Theme.cardFace))
            default: // Fante: a page with a feathered cap.
                context.fill(Path(ellipseIn: CGRect(x: 17, y: 11, width: 14, height: 14)), with: color)
                var cap = Path()
                cap.move(to: CGPoint(x: 15, y: 13))
                cap.addCurve(to: CGPoint(x: 33, y: 11), control1: CGPoint(x: 17, y: 7), control2: CGPoint(x: 28, y: 5))
                cap.addLine(to: CGPoint(x: 38, y: 6))
                cap.addLine(to: CGPoint(x: 36, y: 15))
                cap.addCurve(to: CGPoint(x: 15, y: 13), control1: CGPoint(x: 30, y: 11), control2: CGPoint(x: 21, y: 11))
                cap.closeSubpath()
                context.fill(cap, with: color)
                var body = Path()
                body.move(to: CGPoint(x: 10, y: 42))
                body.addCurve(to: CGPoint(x: 24, y: 28), control1: CGPoint(x: 10, y: 33), control2: CGPoint(x: 16, y: 28))
                body.addCurve(to: CGPoint(x: 38, y: 42), control1: CGPoint(x: 32, y: 28), control2: CGPoint(x: 38, y: 33))
                body.closeSubpath()
                context.fill(body, with: color)
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

private func polygon(_ points: [(CGFloat, CGFloat)]) -> Path {
    var path = Path()
    path.addLines(points.map { CGPoint(x: $0.0, y: $0.1) })
    path.closeSubpath()
    return path
}
