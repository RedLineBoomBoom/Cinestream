package com.cinestream.app;

import android.os.Message;
import android.util.Log;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/**
 * Custom WebChromeClient extending Capacitor's BridgeWebChromeClient.
 * Rejects pop-under and new window creation attempts triggered by third-party embed scripts.
 */
public class AdBlockWebChromeClient extends BridgeWebChromeClient {
    private static final String TAG = "CinestreamAdBlock";

    public AdBlockWebChromeClient(Bridge bridge) {
        super(bridge);
    }

    @Override
    public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
        // Disallow popups and new tabs from embedded video player ad scripts
        Log.d(TAG, "🛑 Blocked Popup Window creation attempt (Dialog: " + isDialog + ", Gesture: " + isUserGesture + ")");
        return false;
    }
}
