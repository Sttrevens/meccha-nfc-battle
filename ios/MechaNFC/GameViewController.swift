import UIKit
import WebKit
import CoreNFC
import AVFAudio

final class GameViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, NFCNDEFReaderSessionDelegate {
    private var webView: WKWebView!
    private var reader: NFCNDEFReaderSession?
    private var scanID: String?
    private let storageKey = "mecha.webStorage.v1"
    private let allowedStorage: Set<String> = ["mecha_nfc_demo_v3", "mecha_nfc_demo_v2", "mecha_coach_v1", "nfcw.base"]
    private var storage: [String: String] = [:]
    private var webErrors: [String] = []
    private var ready = false

    private var nfcEnabled: Bool {
        #if MECHA_NFC_ENABLED
        return NFCNDEFReaderSession.readingAvailable
        #else
        return false
        #endif
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var preferredInterfaceOrientationForPresentation: UIInterfaceOrientation { .landscapeRight }
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 2/255, green: 1/255, blue: 7/255, alpha: 1)
        storage = (UserDefaults.standard.dictionary(forKey: storageKey) as? [String: String] ?? [:]).filter { allowedStorage.contains($0.key) }
        // Respect the silent switch and other apps' audio.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let controller = config.userContentController
        controller.add(self, name: "mecha")
        webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = view.backgroundColor
        webView.scrollView.backgroundColor = view.backgroundColor
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.navigationDelegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        view.addSubview(webView)
        // WKWebView with automatic scroll insets disabled reports zero CSS env
        // insets. Give the game a safe native viewport on notched iPhones.
        let safeArea = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: safeArea.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: safeArea.trailingAnchor),
            webView.topAnchor.constraint(equalTo: safeArea.topAnchor),
            webView.bottomAnchor.constraint(equalTo: safeArea.bottomAnchor)
        ])
        NotificationCenter.default.addObserver(self, selector: #selector(willResignActive), name: UIApplication.willResignActiveNotification, object: nil)
        loadGame()
    }

    private func loadGame() {
        guard let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web") else { return }
        // A WebKit process can be recreated after memory pressure. Use the latest
        // native save on every load, rather than a snapshot from app launch.
        let nativeConfig: [String: Any] = ["nfcEnabled": nfcEnabled, "storage": storage]
        let configData = try! JSONSerialization.data(withJSONObject: nativeConfig, options: [.sortedKeys])
        let configJSON = String(decoding: configData, as: UTF8.self)
        let bridgeURL = Bundle.main.url(forResource: "native-bridge", withExtension: "js", subdirectory: "Web")!
        let bridge = try! String(contentsOf: bridgeURL, encoding: .utf8)
        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: "window.__MECHA_NATIVE_CONFIG__ = \(configJSON);\n" + bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ready = false
        webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    @objc private func willResignActive() {
        // The system NFC sheet also resigns active; NFC owns that foreground session.
        persistStorage()
    }

    private func persistStorage() { UserDefaults.standard.set(storage, forKey: storageKey) }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
              let body = message.body as? [String: Any], let op = body["op"] as? String else { return }
        switch op {
        case "scan":
            guard let id = body["id"] as? String else { return }
            startScan(id: id)
        case "stop":
            guard let id = body["id"] as? String, id == scanID else { return }
            reader?.invalidate()
        case "vibrate":
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case "storage":
            switch body["action"] as? String {
            case "clear": storage.removeAll()
            case "remove":
                guard let key = body["key"] as? String, allowedStorage.contains(key) else { return }
                storage.removeValue(forKey: key)
            case "set":
                guard let key = body["key"] as? String, allowedStorage.contains(key), let value = body["value"] as? String, value.utf8.count <= 262144 else { return }
                storage[key] = value
            default: return
            }
            persistStorage()
        case "ready":
            ready = true
        case "error":
            if let error = body["message"] as? String { webErrors.append(String(error.prefix(2000))) }
        default: break
        }
    }

    private func send(_ event: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: event) else { return }
        let json = String(decoding: data, as: UTF8.self)
        webView.evaluateJavaScript("window.__mechaNative && window.__mechaNative.receive(\(json))", completionHandler: nil)
    }

    private func startScan(id: String) {
        guard nfcEnabled else {
            send(["id": id, "type": "error", "name": "NotSupportedError", "message": "NFC requires an Apple developer signing profile with NFC Tag Reading enabled."])
            return
        }
        guard reader == nil else {
            send(["id": id, "type": "error", "name": "InvalidStateError", "message": "Finish the current NFC scan before starting another."])
            return
        }
        let session = NFCNDEFReaderSession(delegate: self, queue: .main, invalidateAfterFirstRead: false)
        session.alertMessage = "Hold your MECHA card near the top of your iPhone."
        scanID = id
        reader = session
        session.begin()
    }

    func readerSessionDidBecomeActive(_ session: NFCNDEFReaderSession) {
        guard session === reader, let id = scanID else { return }
        send(["id": id, "type": "started"])
    }

    func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {
        guard session === reader, let id = scanID else { return }
        let records: [[String: String]] = messages.flatMap(\.records).compactMap { record in
            if let url = record.wellKnownTypeURIPayload() { return ["recordType": "url", "text": url.absoluteString] }
            let (text, _) = record.wellKnownTypeTextPayload()
            if let text { return ["recordType": "text", "text": text] }
            return nil
        }
        send(["id": id, "type": "reading", "records": records])
        session.alertMessage = records.isEmpty ? "No supported card data found." : "Card read."
        session.invalidate()
    }

    func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        guard session === reader, let id = scanID else { return }
        reader = nil
        scanID = nil
        let code = (error as NSError).code
        if code == NFCReaderError.readerSessionInvalidationErrorUserCanceled.rawValue || code == NFCReaderError.readerSessionInvalidationErrorFirstNDEFTagRead.rawValue {
            send(["id": id, "type": "closed"])
        } else {
            send(["id": id, "type": "error", "name": "NotReadableError", "message": error.localizedDescription])
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Only the packaged game can reach native NFC and save storage.
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        decisionHandler(url.isFileURL ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadGame() }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        #if DEBUG
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in self?.captureDiagnostics() }
        #endif
    }

    #if DEBUG
    private func captureDiagnostics() {
        let mode = ProcessInfo.processInfo.arguments.first { $0.hasPrefix("--mecha-qa=") }?.components(separatedBy: "=").last ?? "launch"
        let prepare: String
        switch mode {
        case "collect":
            prepare = "__mecha.goRoot('scan'); __mecha.scanCard('h2','qa'); __mecha.save();"
        case "hangar": prepare = "__mecha.goRoot('hangar');"
        case "scan": prepare = "__mecha.goRoot('scan');"
        default: prepare = ""
        }
        webView.evaluateJavaScript(prepare) { [weak self] _, error in
            if let error { self?.webErrors.append(error.localizedDescription) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self?.writeDiagnostics(mode: mode) }
        }
    }

    private func writeDiagnostics(mode: String) {
        let script = """
        JSON.stringify({title:document.title,screen:window.__mecha?.NAV.cur,owned:[...(window.__mecha?.G.owned||[])],build:window.__mecha?.G.build,viewport:[innerWidth,innerHeight],phone:document.querySelector('#phone')?.getBoundingClientRect().toJSON(),gl:!!window.MECHA3D?.supported,stats:window.MECHA3D?.debug?.stats(),stored:localStorage.getItem('mecha_nfc_demo_v3'),bridge:window.__mechaNative?.diagnostics(),nfc:('NDEFReader' in window)})
        """
        webView.evaluateJavaScript(script) { [weak self] result, error in
            guard let self else { return }
            var diagnostics: [String: Any] = ["mode": mode, "nativeReady": self.ready, "nativeErrors": self.webErrors, "nfcEnabled": self.nfcEnabled, "date": ISO8601DateFormatter().string(from: Date())]
            diagnostics["nativeSafeArea"] = [self.view.safeAreaInsets.left, self.view.safeAreaInsets.top, self.view.safeAreaInsets.right, self.view.safeAreaInsets.bottom]
            if let error { diagnostics["evaluationError"] = error.localizedDescription }
            if let raw = result as? String, let data = raw.data(using: .utf8), let state = try? JSONSerialization.jsonObject(with: data) { diagnostics["web"] = state }
            let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            if let data = try? JSONSerialization.data(withJSONObject: diagnostics, options: [.prettyPrinted, .sortedKeys]) { try? data.write(to: directory.appendingPathComponent("diagnostics-\(mode).json"), options: .atomic) }
            // Capture the actual UIKit hierarchy, including the WebGL surface.
            let renderer = UIGraphicsImageRenderer(bounds: self.view.bounds)
            let image = renderer.image { _ in self.view.drawHierarchy(in: self.view.bounds, afterScreenUpdates: true) }
            if let png = image.pngData() { try? png.write(to: directory.appendingPathComponent("screen-\(mode).png"), options: .atomic) }
        }
    }
    #endif
}
