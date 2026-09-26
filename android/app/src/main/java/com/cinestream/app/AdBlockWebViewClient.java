package com.cinestream.app;

import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

/**
 * Custom WebViewClient extending Capacitor's BridgeWebViewClient.
 * Intercepts all outgoing network requests and url navigations to filter ads.
 */
public class AdBlockWebViewClient extends BridgeWebViewClient {
    private static final String TAG = "CinestreamAdBlock";

    public AdBlockWebViewClient(Bridge bridge) {
        super(bridge);
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        if (request != null && request.getUrl() != null) {
            if (AdBlocker.isAd(request.getUrl())) {
                return AdBlocker.createEmptyResponse();
            }
        }
        return super.shouldInterceptRequest(view, request);
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if (request != null && request.getUrl() != null) {
            if (AdBlocker.isAd(request.getUrl())) {
                Log.d(TAG, "🛑 Blocked Navigation to Ad URL: " + request.getUrl());
                return true; // Cancel navigation
            }
        }
        return super.shouldOverrideUrlLoading(view, request);
    }
}
