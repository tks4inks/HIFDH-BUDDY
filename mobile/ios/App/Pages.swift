import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// Shows the bundled revision pages.
struct Pages: UIViewRepresentable {
    let bridge: Bridge

    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Files(), forURLScheme: Files.scheme)
        c.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "safha")
        c.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = bridge
        web.allowsBackForwardNavigationGestures = true
        bridge.web = web
        web.load(URLRequest(url: URL(string: "\(Files.scheme)://localhost/index.html")!))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}
}

/// Serves the site folder inside the app.
final class Files: NSObject, WKURLSchemeHandler {
    static let scheme = "safha"
    private let root = Bundle.main.bundleURL.appendingPathComponent("site").standardizedFileURL

    func webView(_ web: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        let data = file.path.hasPrefix(root.path + "/") ? try? Data(contentsOf: file, options: .mappedIfSafe) : nil
        let types = ["js": "text/javascript", "webmanifest": "application/manifest+json", "ttf": "font/ttf", "woff2": "font/woff2"]
        let type = types[file.pathExtension] ?? UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let head = ["Content-Type": type, "Content-Length": "\(data?.count ?? 0)"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ web: WKWebView, stop task: WKURLSchemeTask) {}
}
