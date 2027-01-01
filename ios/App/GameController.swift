import AVFoundation
import UIKit
import UserNotifications
import WebKit

/// 앱 안에 담긴 게임 화면을 보여주고, 게임이 부탁하는 진동, 알림, 공유, 저장을 맡는다.
final class GameController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private let store = SaveFile()
    private let tap = UIImpactFeedbackGenerator(style: .light)
    private let cheer = UINotificationFeedbackGenerator()
    private var web: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Sky")
        // 무음 스위치를 따르고, 듣고 있던 음악을 끊지 않는다
        try? AVAudioSession.sharedInstance().setCategory(.ambient)

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleFiles(), forURLScheme: "app")
        config.userContentController.add(self, name: "app")
        config.mediaTypesRequiringUserActionForPlayback = []
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.allowsLinkPreview = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        web.load(URLRequest(url: URL(string: "app://game/index.html")!))
    }

    // MARK: 게임이 보낸 부탁

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "save":
            if let key = body["key"] as? String, let value = body["value"] as? String { store.set(key, value) }
        case "buzz":
            if body["done"] as? Bool == true { cheer.notificationOccurred(.success) } else { tap.impactOccurred() }
        case "color":
            if let sky = body["sky"] as? String, let color = UIColor(hex: sky) { view.backgroundColor = color }
        case "share":
            share(text: body["text"] as? String ?? "", link: body["url"] as? String ?? "")
        case "remind":
            remind(on: body["on"] as? Bool ?? false, at: body["at"] as? String ?? "")
        default: break
        }
    }

    private func share(text: String, link: String) {
        let items: [Any] = [text] + (URL(string: link).map { [$0] } ?? [])
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        sheet.popoverPresentationController?.permittedArrowDirections = []
        present(sheet, animated: true)
    }

    /// 매일 한 번, 기기 안에서만 울리는 복습 알림
    private func remind(on: Bool, at time: String) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ["daily"])
        let parts = time.split(separator: ":").compactMap { Int($0) }
        guard on, parts.count >= 2 else { return }
        center.requestAuthorization(options: [.alert, .sound]) { [weak self] allowed, _ in
            guard allowed else {
                DispatchQueue.main.async { self?.web.evaluateJavaScript("remindDenied()", completionHandler: nil) }
                return
            }
            let content = UNMutableNotificationContent()
            content.title = "차례차례 퍼즐"
            content.body = "오늘도 한 판 밀면서 순서를 외워 볼까요?"
            content.sound = .default
            let trigger = UNCalendarNotificationTrigger(dateMatching: DateComponents(hour: parts[0], minute: parts[1]), repeats: true)
            center.add(UNNotificationRequest(identifier: "daily", content: content, trigger: trigger))
        }
    }

    // MARK: 화면 이동

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == "app" {
            // 새 화면이 열릴 때마다 저장된 기록을 먼저 넣어 준다
            let scripts = webView.configuration.userContentController
            scripts.removeAllUserScripts()
            scripts.addUserScript(WKUserScript(source: "window.SAVED = \(store.json);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            UIApplication.shared.open(url)
        }
    }

    /// 메모리가 모자라 화면이 꺼졌으면 다시 연다
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}

extension UIColor {
    convenience init?(hex: String) {
        guard hex.hasPrefix("#"), hex.count == 7, let n = Int(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: CGFloat(n >> 16 & 255) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
    }
}
