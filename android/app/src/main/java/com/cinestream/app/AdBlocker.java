package com.cinestream.app;

import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Built-in AdGuard / AdBlock Engine for Cinestream Android APK.
 * Intercepts and blocks malicious ad networks, pop-unders, redirect traps,
 * tracking pixels, and gambling scripts at the native Android network layer.
 */
public class AdBlocker {
    private static final String TAG = "CinestreamAdBlock";

    // Domains explicitly allowed (Streaming engines, TMDB, Subtitles, YouTube, CDNs)
    private static final Set<String> WHITELISTED_HOSTS = new HashSet<>(Arrays.asList(
        "localhost",
        "127.0.0.1",
        "capacitor",
        "themoviedb.org",
        "tmdb.org",
        "image.tmdb.org",
        "api.themoviedb.org",
        "youtube.com",
        "www.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
        "googlevideo.com",
        "ytimg.com",
        "fonts.googleapis.com",
        "fonts.gstatic.com",
        "opensubtitles.org",
        "api.opensubtitles.org",
        "opensubtitles.com",
        "api.opensubtitles.com",
        "subsource.net",
        "w3schools.com",
        "cdnjs.cloudflare.com",
        "cdn.jsdelivr.net",
        "vidsrc.to",
        "vidsrc.me",
        "vidsrc.pm",
        "vidsrc.xyz",
        "vidsrc.in",
        "vidsrc.net",
        "autoembed.cc",
        "autoembed.to",
        "vidlink.pro",
        "player.vidlink.pro",
        "videasy.net",
        "player.videasy.net",
        "videasy.to",
        "player.videasy.to",
        "2embed.cc",
        "2embed.to",
        "superembed.stream",
        "streamwish.com",
        "vidmoly.me",
        "majorplay.net",
        "horizonacademy.site",
        "belajarsmart.site"
    ));

    // Known ad networks, pop-under networks, and malicious ad servers
    private static final Set<String> BLOCKED_HOSTS = new HashSet<>(Arrays.asList(
        // Adsterra network
        "adsterra.com", "adsterr.com", "adsterratech.com",
        // PropellerAds / Monetag
        "propellerads.com", "monetag.com", "proparm.com", "propellerclick.com",
        // PopAds & PopCash
        "popads.net", "popcash.net", "popunder.net", "poulpe.net",
        // ExoClick & adult/malicious networks
        "exoclick.com", "exosrv.com", "exoclick.net",
        // TrafficJunky & JuicyAds
        "trafficjunky.com", "trafficjunky.net", "juicyads.com",
        // ClickAdu & HilltopAds
        "clickadu.com", "hilltopads.com", "hilltopads.net",
        // Common popup & redirect relays
        "adkernel.com", "adnxs.com", "ib.adnxs.com",
        "criteo.com", "criteo.net",
        "taboola.com", "outbrain.com", "mgid.com",
        "doubleclick.net", "googlesyndication.com", "googleadservices.com",
        "yadro.ru", "an.yandex.ru",
        "onclickpredictiv.com", "onclickmega.com", "onclickperformance.com",
        "bet365.com", "1xbet.com", "sbobet.com"
    ));

    // Substrings / Keywords that indicate an ad server or gambling relay
    private static final String[] AD_KEYWORDS = new String[] {
        "adsterra",
        "propeller",
        "monetag",
        "popads",
        "popcash",
        "exoclick",
        "exosrv",
        "clickadu",
        "hilltopads",
        "juicyads",
        "adservice",
        "adsystem",
        "adkeeper",
        "adserver",
        "syndication",
        "onclick",
        "zeroredirect",
        "slot88",
        "judibola",
        "pragmaticplay",
        "maxwin",
        "gacor",
        "coinhive"
    };

    /**
     * Determines whether the given URI belongs to an ad network, tracker, or pop-under.
     */
    public static boolean isAd(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
            return false;
        }

        String host = uri.getHost();
        if (host == null || host.isEmpty()) return false;
        host = host.toLowerCase(Locale.ROOT);

        // 1. Check Whitelist
        if (isWhitelisted(host)) {
            return false;
        }

        // 2. Exact or Root Domain Blacklist Check
        if (isBlockedHost(host)) {
            Log.d(TAG, "🛑 Blocked Blacklisted Ad Host: " + host);
            return true;
        }

        // 3. Keyword / Signature Matching
        for (String kw : AD_KEYWORDS) {
            if (host.contains(kw)) {
                Log.d(TAG, "🛑 Blocked Ad Keyword Pattern [" + kw + "] in Host: " + host);
                return true;
            }
        }

        // 4. Path-level Ad Tracker Inspection
        String path = uri.getPath();
        if (path != null) {
            String lowerPath = path.toLowerCase(Locale.ROOT);
            if (lowerPath.contains("/popunder") || lowerPath.contains("/adclick") || lowerPath.contains("/serving-sys")) {
                Log.d(TAG, "🛑 Blocked Ad Path Signature: " + uri);
                return true;
            }
        }

        return false;
    }

    private static boolean isWhitelisted(String host) {
        if (WHITELISTED_HOSTS.contains(host)) return true;
        for (String white : WHITELISTED_HOSTS) {
            if (host.endsWith("." + white)) return true;
        }
        return false;
    }

    private static boolean isBlockedHost(String host) {
        if (BLOCKED_HOSTS.contains(host)) return true;
        for (String blocked : BLOCKED_HOSTS) {
            if (host.endsWith("." + blocked)) return true;
        }
        return false;
    }

    /**
     * Creates a dummy, zero-byte HTTP 200 response to silence blocked ad requests
     * without triggering broken-network errors in third-party embed players.
     */
    public static WebResourceResponse createEmptyResponse() {
        return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
    }
}
