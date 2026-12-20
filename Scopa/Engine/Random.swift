import Foundation

// Swift port of web/engine/src/random.ts.
//
// JavaScript's `Math.imul` and `>>> 0` are 32-bit wrapping operations, which map
// directly onto Swift's UInt32 overflow operators (`&*`, `&+`). Using them gives
// bit-for-bit the same numbers, so a seed shuffles the deck identically on the
// server, the website and this app.

/// Small seedable random number generator (mulberry32). Not cryptographically secure.
struct SeededRandom {
    private var state: UInt32

    init(seed: UInt32) {
        state = seed
    }

    /// A number in [0, 1), like JavaScript's `Math.random()`.
    mutating func next() -> Double {
        state = state &+ 0x6D2B_79F5
        var t = state
        t = (t ^ (t >> 15)) &* (t | 1)
        t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
        return Double(t ^ (t >> 14)) / 4_294_967_296
    }
}

/// Mixes two integers into a new seed (used to derive a per-round seed).
func deriveSeed(_ seed: UInt32, salt: Int) -> UInt32 {
    var h = seed ^ ((UInt32(truncatingIfNeeded: salt) &+ 0x9E37_79B9) &* 0x85EB_CA6B)
    h = (h ^ (h >> 16)) &* 0x7FEB_352D
    h = (h ^ (h >> 15)) &* 0x846C_A68B
    return h ^ (h >> 16)
}

/// Fisher–Yates shuffle returning a new array.
func shuffled<T>(_ items: [T], using rng: inout SeededRandom) -> [T] {
    var result = items
    var i = result.count - 1
    while i > 0 {
        let j = Int((rng.next() * Double(i + 1)).rounded(.down))
        result.swapAt(i, j)
        i -= 1
    }
    return result
}

func randomSeed() -> UInt32 {
    UInt32.random(in: .min ... .max)
}
