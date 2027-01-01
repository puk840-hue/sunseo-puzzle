import SwiftUI

@main
struct CharyeApp: App {
    var body: some Scene {
        WindowGroup { GameView().ignoresSafeArea() }
    }
}

struct GameView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> GameController { GameController() }
    func updateUIViewController(_ controller: GameController, context: Context) {}
}
