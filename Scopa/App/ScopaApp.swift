import SwiftUI

@main
struct ScopaApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
                #if os(macOS)
                .frame(minWidth: 420, minHeight: 680)
                #endif
        }
        #if os(macOS)
        .defaultSize(width: 560, height: 920)
        .windowResizability(.contentMinSize)
        #endif
    }
}

/// Switches between the app's screens.
struct RootView: View {
    private enum Screen {
        case home
        case local(LocalGame)
        case tutorial(TutorialGame)
        case friends
        case room(OnlineRoom)
    }

    @State private var screen: Screen = .home
    @State private var hasSavedGame = LocalGame.hasSavedGame
    @AppStorage(PrefKey.playerName) private var playerName = ""
    @AppStorage(PrefKey.tutorialDone) private var tutorialDone = false

    var body: some View {
        ZStack {
            FeltBackground()
            switch screen {
            case .home:
                HomeView(
                    onPlay: { settings in show(.local(LocalGame(settings: settings))) },
                    onContinue: hasSavedGame ? { continueSavedGame() } : nil,
                    onFriends: { show(.friends) },
                    onTutorial: startTutorial
                )
                .transition(.opacity)
            case .local(let game):
                GameView(
                    game: game.view,
                    session: game,
                    onLeave: {
                        game.stop()
                        goHome()
                    },
                    onPlayAgain: {
                        game.stop()
                        show(.local(LocalGame(settings: game.settings)))
                    }
                )
                .transition(.opacity)
            case .tutorial(let tutorial):
                GameView(
                    game: tutorial.view,
                    session: tutorial,
                    onLeave: {
                        tutorial.stop()
                        goHome()
                    },
                    onPlayAgain: goHome
                )
                .transition(.opacity)
            case .friends:
                FriendsView(onBack: goHome, onOpenRoom: { code in
                    show(.room(OnlineRoom(code: code, playerName: playerName)))
                })
                .transition(.opacity)
            case .room(let room):
                RoomScreen(room: room, onLeave: { show(.friends) })
                    .transition(.opacity)
            }
        }
        .foregroundStyle(Theme.text)
        .tint(Theme.accent)
        .preferredColorScheme(.dark)
    }

    private func show(_ next: Screen) {
        withAnimation(.easeInOut(duration: 0.25)) { screen = next }
    }

    private func goHome() {
        hasSavedGame = LocalGame.hasSavedGame
        show(.home)
    }

    private func continueSavedGame() {
        if let game = LocalGame.loadSaved() {
            show(.local(game))
        } else {
            hasSavedGame = false
        }
    }

    private func startTutorial() {
        let tutorial = TutorialGame(playerName: playerName) {
            tutorialDone = true
            goHome()
        }
        show(.tutorial(tutorial))
    }
}
