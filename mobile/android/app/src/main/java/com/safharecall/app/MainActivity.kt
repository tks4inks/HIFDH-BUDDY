package com.safharecall.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/** Shows the bundled revision pages. */
class MainActivity : Activity() {
    lateinit var web: WebView
        private set
    private lateinit var bridge: Bridge

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val files = WebViewAssetLoader.AssetsPathHandler(this)
        val loader = WebViewAssetLoader.Builder().addPathHandler("/", files).build()
        web = WebView(this).apply {
            setBackgroundColor(Color.WHITE)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
                    if (r.url.host != HOST) return null
                    // Anything that is not in the app, such as the site's own functions, is simply absent.
                    return loader.shouldInterceptRequest(r.url)?.takeIf { it.data != null }
                        ?: WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
                }

                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                    if (r.url.host == HOST) return false
                    openOutside(r.url)
                    return true
                }
            }
        }
        bridge = Bridge(this)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))
            WebViewCompat.addWebMessageListener(web, "safhaBridge", setOf("https://$HOST"), bridge)
        val root = FrameLayout(this).apply { setBackgroundColor(getColor(R.color.deep)); addView(web) }
        root.setOnApplyWindowInsetsListener { v, i ->
            if (Build.VERSION.SDK_INT >= 30) {
                val s = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                v.setPadding(s.left, s.top, s.right, s.bottom)
                WindowInsets.CONSUMED
            } else {
                @Suppress("DEPRECATION")
                v.setPadding(i.systemWindowInsetLeft, i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom)
                @Suppress("DEPRECATION") i.consumeSystemWindowInsets()
            }
        }
        setContentView(root)
        web.loadUrl("https://$HOST/index.html")
    }

    fun openOutside(url: Uri) {
        if (url.scheme == "https" || url.scheme == "mailto") runCatching { startActivity(Intent(Intent.ACTION_VIEW, url)) }
    }

    override fun onStart() { super.onStart(); visible = true }
    override fun onStop() { visible = false; super.onStop() }

    override fun onResume() {
        super.onResume()
        LockService.quiet()
        Alarms.schedule(this)
        LockService.sync(this)
        bridge.changed()
    }

    override fun onDestroy() { bridge.close(); web.destroy(); super.onDestroy() }

    override fun onRequestPermissionsResult(code: Int, names: Array<String>, results: IntArray) {
        super.onRequestPermissionsResult(code, names, results)
        bridge.permission(code, results.firstOrNull() == 0)
    }

    @Deprecated("The pages keep their own history")
    override fun onBackPressed() { if (web.canGoBack()) web.goBack() else moveTaskToBack(true) }

    companion object {
        const val HOST = WebViewAssetLoader.DEFAULT_DOMAIN
        var visible = false
            private set
    }
}
