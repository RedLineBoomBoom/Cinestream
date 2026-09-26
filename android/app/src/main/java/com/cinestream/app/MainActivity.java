package com.cinestream.app;

import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                WebSettings settings = webView.getSettings();
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setMediaPlaybackRequiresUserGesture(false);

                // Anti-Popup & Anti-Window Hijack settings
                settings.setJavaScriptCanOpenWindowsAutomatically(false);
                settings.setSupportMultipleWindows(false);

                // Ensure third-party cookies are accepted for media and YouTube embeds
                CookieManager cookieManager = CookieManager.getInstance();
                cookieManager.setAcceptCookie(true);
                cookieManager.setAcceptThirdPartyCookies(webView, true);

                // Attach Built-in Native AdBlock & Anti-Popup Interceptors
                webView.setWebViewClient(new AdBlockWebViewClient(getBridge()));
                webView.setWebChromeClient(new AdBlockWebChromeClient(getBridge()));

                // Strip "; wv" and "Version/4.0 " from UserAgent to prevent Google/YouTube bot verification challenges
                String userAgent = settings.getUserAgentString();
                if (userAgent != null && userAgent.contains("; wv")) {
                    settings.setUserAgentString(userAgent.replace("; wv", "").replace("Version/4.0 ", ""));
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}
