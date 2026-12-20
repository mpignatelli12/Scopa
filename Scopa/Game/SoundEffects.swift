import AVFoundation
import Foundation

/// Tiny synthesized sound effects — the same recipes as the web app's
/// sound.ts. Everything is generated in code, so there are no audio files.
///
/// Each effect is rendered once into a buffer of samples (tones with a quick
/// attack and decay, plus filtered noise "flicks" that sound like a card
/// snapping onto felt), then played through AVAudioEngine.
@MainActor
final class SoundEffects {
    enum Effect: Hashable {
        case place
        case capture(big: Bool)
        case scopa
        case deal
        case turn
        case win
        case lose
    }

    static let shared = SoundEffects()

    private let engine = AVAudioEngine()
    private let players = (0..<4).map { _ in AVAudioPlayerNode() }
    private var nextPlayer = 0
    private var cache: [Effect: AVAudioPCMBuffer] = [:]
    private let sampleRate = 44_100.0
    private lazy var format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1)

    private init() {}

    func play(_ effect: Effect) {
        guard UserDefaults.standard.object(forKey: PrefKey.sound) as? Bool ?? true else { return }
        guard startIfNeeded(), let buffer = buffer(for: effect) else { return }
        let player = players[nextPlayer]
        nextPlayer = (nextPlayer + 1) % players.count
        player.scheduleBuffer(buffer, at: nil, options: .interrupts)
        if !player.isPlaying { player.play() }
    }

    /// Lazily starts the audio engine. Returns false if audio isn't available.
    private func startIfNeeded() -> Bool {
        if engine.isRunning { return true }
        guard let format else { return false }
        #if os(iOS)
        // Ambient: mixes with music and respects the silent switch.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
        #endif
        if players[0].engine == nil {
            for player in players {
                engine.attach(player)
                engine.connect(player, to: engine.mainMixerNode, format: format)
            }
        }
        do {
            try engine.start()
            return true
        } catch {
            return false
        }
    }

    // MARK: - Synthesis

    private enum Wave { case sine, triangle }

    private struct Recipe {
        var length: Double
        var tones: [(freq: Double, at: Double, duration: Double, volume: Double, wave: Wave)] = []
        var flicks: [(at: Double, volume: Double, brightness: Double)] = []
    }

    private func recipe(for effect: Effect) -> Recipe {
        switch effect {
        case .place:
            return Recipe(length: 0.1, flicks: [(0, 0.18, 2400)])
        case .capture(let big):
            return Recipe(
                length: 0.4,
                tones: [(660, 0.03, 0.18, 0.08, .triangle), (big ? 990 : 880, 0.1, 0.24, 0.08, .triangle)],
                flicks: [(0, 0.16, 3000)]
            )
        case .scopa:
            let notes = [523.0, 659, 784, 1047, 1319]
            return Recipe(length: 0.7, tones: notes.enumerated().map { ($0.element, Double($0.offset) * 0.07, 0.35, 0.1, .triangle) })
        case .deal:
            return Recipe(length: 0.3, flicks: (0..<3).map { (Double($0) * 0.09, 0.12, 2000 + Double($0) * 300) })
        case .turn:
            return Recipe(length: 0.45, tones: [(740, 0, 0.22, 0.07, .sine), (988, 0.09, 0.3, 0.06, .sine)])
        case .win:
            let notes = [523.0, 659, 784, 659, 784, 1047]
            return Recipe(length: 1.1, tones: notes.enumerated().map { ($0.element, Double($0.offset) * 0.12, 0.4, 0.1, .triangle) })
        case .lose:
            let notes = [392.0, 349, 330]
            return Recipe(length: 0.85, tones: notes.enumerated().map { ($0.element, Double($0.offset) * 0.16, 0.45, 0.07, .sine) })
        }
    }

    private func buffer(for effect: Effect) -> AVAudioPCMBuffer? {
        if let cached = cache[effect] { return cached }
        guard let format else { return nil }
        let recipe = recipe(for: effect)
        let frames = AVAudioFrameCount(recipe.length * sampleRate)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames),
              let samples = buffer.floatChannelData?[0]
        else { return nil }
        buffer.frameLength = frames
        let count = Int(frames)
        for i in 0..<count { samples[i] = 0 }

        for tone in recipe.tones {
            let start = Int(tone.at * sampleRate)
            let length = Int(tone.duration * sampleRate)
            for i in 0..<length where start + i < count {
                let t = Double(i) / sampleRate
                let phase = (t * tone.freq).truncatingRemainder(dividingBy: 1)
                let wave = tone.wave == .sine ? sin(2 * .pi * phase) : 4 * abs(phase - 0.5) - 1
                // Quick 10 ms attack, then exponential decay to silence.
                let envelope = t < 0.01 ? t / 0.01 : pow(0.0001 / 1, (t - 0.01) / (tone.duration - 0.01))
                samples[start + i] += Float(wave * envelope * tone.volume)
            }
        }

        var noise = SystemRandomNumberGenerator()
        for flick in recipe.flicks {
            let start = Int(flick.at * sampleRate)
            let length = Int(0.06 * sampleRate)
            var filter = BandPass(frequency: flick.brightness, q: 0.8, sampleRate: sampleRate)
            for i in 0..<length where start + i < count {
                let decay = pow(1 - Double(i) / Double(length), 3)
                let white = Double.random(in: -1...1, using: &noise) * decay
                samples[start + i] += Float(filter.process(white) * flick.volume * 2)
            }
        }
        cache[effect] = buffer
        return buffer
    }
}

/// A biquad band-pass filter (RBJ cookbook), like Web Audio's BiquadFilterNode.
private struct BandPass {
    private var b0, b1, b2, a1, a2: Double
    private var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0

    init(frequency: Double, q: Double, sampleRate: Double) {
        let w0 = 2 * Double.pi * frequency / sampleRate
        let alpha = sin(w0) / (2 * q)
        let a0 = 1 + alpha
        b0 = alpha / a0
        b1 = 0
        b2 = -alpha / a0
        a1 = -2 * cos(w0) / a0
        a2 = (1 - alpha) / a0
    }

    mutating func process(_ x: Double) -> Double {
        let y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1
        x1 = x
        y2 = y1
        y1 = y
        return y
    }
}
