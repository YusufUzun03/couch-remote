import SwiftUI
import WebKit

/// Demo mode for App Review and for anyone without a PC: runs the bundled copy of the web app with a local fake PC.
/// Nothing leaves the phone and no pairing data is stored.
struct DemoView: UIViewRepresentable {
    let onExit: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onExit: onExit) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)
        let controller = WKUserContentController()
        controller.add(context.coordinator, name: "demoExit")
        // Same as the paired shell: the page treats the shell as an installed app and skips the Safari guide.
        controller.addUserScript(WKUserScript(
            source: "try { Object.defineProperty(navigator, 'standalone', { get: function () { return true; } }); } catch (e) {}",
            injectionTime: .atDocumentStart, forMainFrameOnly: false))
        config.userContentController = controller

        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.load(URLRequest(url: URL(string: "\(BundleSchemeHandler.scheme)://app/app?demo=1")!))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler {
        let onExit: () -> Void
        init(onExit: @escaping () -> Void) { self.onExit = onExit }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            DispatchQueue.main.async { self.onExit() }
        }
    }
}

/// Serves the web app folder bundled in the app (`web/`) under couchdemo://app/, so the page's absolute paths work.
/// Unknown paths (the PC's /api) answer 404, so the page never reaches a network.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "couchdemo"
    private let root = Bundle.main.url(forResource: "web", withExtension: nil)

    private static let types = [
        "html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml",
        "png": "image/png", "json": "application/json", "webmanifest": "application/manifest+json",
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let root else { return fail(task, 404, nil) }
        var path = url.path
        if path.isEmpty || path == "/" || path == "/app" { path = "/app.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        // Stay inside the bundled folder
        guard file.path.hasPrefix(root.standardizedFileURL.path), let data = try? Data(contentsOf: file) else {
            return fail(task, 404, url)
        }
        let mime = Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
        let headers = ["Content-Type": "\(mime); charset=utf-8", "Content-Length": "\(data.count)", "Cache-Control": "no-store"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    private func fail(_ task: WKURLSchemeTask, _ code: Int, _ url: URL?) {
        let u = url ?? task.request.url ?? URL(string: "\(Self.scheme)://app/")!
        task.didReceive(HTTPURLResponse(url: u, statusCode: code, httpVersion: "HTTP/1.1", headerFields: nil)!)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
