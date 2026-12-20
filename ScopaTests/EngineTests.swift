import Foundation
import Testing
@testable import Scopa

@Suite("Engine rules")
struct EngineTests {
    private func cards(_ ids: String...) -> [Card] { ids.compactMap(Card.init(id:)) }

    @Test func parsesCardIDs() {
        #expect(Card(id: "coins-7") == Card(.coins, 7))
        #expect(Card(id: "cups-10")?.rankName == "Re")
        #expect(Card(id: "cups-11") == nil)
        #expect(Card(id: "cups-07") == nil)
        #expect(Card(id: "hearts-3") == nil)
        #expect(createDeck().count == 40)
    }

    @Test func matchComesBeforeSums() {
        // A 5 must take the 5, even though 2 + 3 also make 5.
        let options = findCaptures(Card(.cups, 5), table: cards("swords-5", "coins-2", "clubs-3"))
        #expect(options.map { $0.map(\.id) } == [["swords-5"]])
    }

    @Test func rejectsIllegalPlays() throws {
        let players = [PlayerInfo(id: "a", name: "A"), PlayerInfo(id: "b", name: "B")]
        let state = GameState.newGame(players: players, seed: 7)
        let card = state.players[0].hand[0]
        if case .failure(let error) = state.applying(.play(seat: 1, cardId: card.id, captureIds: nil)) {
            #expect(error == .notYourTurn)
        } else {
            Issue.record("Playing out of turn should fail")
        }
        if case .failure(let error) = state.applying(.nextRound) {
            #expect(error == .roundNotOver)
        } else {
            Issue.record("Next round mid-round should fail")
        }
    }

    @Test func viewHidesOtherHands() {
        let players = (0..<4).map { PlayerInfo(id: "p\($0)", name: "P\($0)") }
        let view = GameState.newGame(players: players, seed: 99).view(for: 2)
        #expect(view.players[2].hand?.count == 3)
        #expect(view.players.filter { $0.hand != nil }.count == 1)
        #expect(view.deckCount == 40 - 4 - 12)
        #expect(view.isTeamGame)
        #expect(view.players.map(\.side) == [0, 1, 0, 1])
    }

    @Test func normalizesRoomCodes() {
        #expect(RoomCode.normalize(" abcd ") == "ABCD")
        #expect(RoomCode.normalize("AB1D") == nil) // 1 isn't in the alphabet (looks like I)
        #expect(RoomCode.normalize("ABCDE") == nil)
    }

    @Test func encodesClientMessages() throws {
        let json = try ClientMessage.play(cardId: "coins-7", captureIds: ["cups-3", "clubs-4"]).encoded()
        let object = try #require(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any])
        #expect(object["type"] as? String == "play")
        #expect(object["cardId"] as? String == "coins-7")
        #expect(object["captureIds"] as? [String] == ["cups-3", "clubs-4"])
    }

    @Test func decodesServerState() throws {
        // A lobby message exactly as the server sends it.
        let json = """
        {"type":"state","room":{"code":"QX7P","status":"lobby","settings":{"playerCount":2,"targetScore":11,"botDifficulty":"normal"},
        "seats":[{"seat":0,"name":"Ann","isBot":false,"connected":true,"isHost":true,"isYou":true},null],
        "yourSeat":0,"youAreHost":true,"spectators":0},"game":null,"events":[],"staged":null}
        """
        let message = try JSONDecoder().decode(ServerMessage.self, from: Data(json.utf8))
        guard case let .state(room, game, _, staged) = message else {
            Issue.record("Expected a state message")
            return
        }
        #expect(room.code == "QX7P")
        #expect(room.seats.count == 2 && room.seats[1] == nil)
        #expect(game == nil && staged == nil)
    }
}
