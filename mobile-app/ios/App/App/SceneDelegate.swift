import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        // Main.storyboard (UISceneStoryboardFile) already builds the window with a
        // MainViewController when UIKit loads it; only build one here if it did not,
        // so there is never a second bridge / WebView.
        if window?.rootViewController == nil {
            window = UIWindow(windowScene: windowScene)
            window?.rootViewController = MainViewController()
        }
        window?.makeKeyAndVisible()

        // iPad: the game is a fixed landscape court, so keep it full screen instead of a small
        // resizable window (newer iPadOS ignores UIRequiresFullScreen in windowed mode).
        if UIDevice.current.userInterfaceIdiom == .pad {
            let bounds = windowScene.screen.bounds
            let size = CGSize(width: max(bounds.width, bounds.height), height: min(bounds.width, bounds.height))
            windowScene.sizeRestrictions?.minimumSize = size
            windowScene.sizeRestrictions?.maximumSize = size
        }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
