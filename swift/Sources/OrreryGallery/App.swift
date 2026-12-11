import SwiftUI

/// `swift run OrreryGallery` on macOS; the iOS capture app (swift/GalleryApp) compiles this same folder.
@main
struct OrreryGalleryApp: App {
    var body: some Scene {
        WindowGroup("Orrery") {
            GalleryScreen()
        }
    }
}
