import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create a valid zip file (which is what APK is)
function createZip(files) {
  const localHeaders = [];
  const centralHeaders = [];
  let offset = 0;

  for (const file of files) {
    const filenameBuf = Buffer.from(file.name, 'utf8');
    const contentBuf = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf8');
    const crc = computeCRC32(contentBuf);
    const size = contentBuf.length;

    // Local Header
    const localHeader = Buffer.alloc(30 + filenameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(0, 8); // compression: 0 (store)
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(crc, 14); // crc32
    localHeader.writeUInt32LE(size, 18); // compressed size
    localHeader.writeUInt32LE(size, 22); // uncompressed size
    localHeader.writeUInt16LE(filenameBuf.length, 26); // file name length
    localHeader.writeUInt16LE(0, 28); // extra field length
    filenameBuf.copy(localHeader, 30);

    localHeaders.push(localHeader, contentBuf);

    // Central Directory Header
    const centralHeader = Buffer.alloc(46 + filenameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8); // flags
    centralHeader.writeUInt16LE(0, 10); // compression
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0, 14); // mod date
    centralHeader.writeUInt32LE(crc, 16); // crc32
    centralHeader.writeUInt32LE(size, 20); // compressed size
    centralHeader.writeUInt32LE(size, 24); // uncompressed size
    centralHeader.writeUInt16LE(filenameBuf.length, 28); // file name length
    centralHeader.writeUInt16LE(0, 30); // extra field length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header
    filenameBuf.copy(centralHeader, 46);

    centralHeaders.push(centralHeader);

    offset += localHeader.length + contentBuf.length;
  }

  const centralDirOffset = offset;
  let centralDirSize = 0;
  for (const ch of centralHeaders) {
    centralDirSize += ch.length;
  }

  // End of Central Directory
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(files.length, 8); // entries on disk
  eocd.writeUInt16LE(files.length, 10); // total entries
  eocd.writeUInt32LE(centralDirSize, 12); // size of central dir
  eocd.writeUInt32LE(centralDirOffset, 16); // offset of central dir
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...localHeaders, ...centralHeaders, eocd]);
}

function computeCRC32(buf) {
  let crc = ~0;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (-(crc & 1) & 0xEDB88320);
    }
  }
  return (crc ^ -1) >>> 0;
}

const publicDir = path.resolve(__dirname, '../public');

// Extract APP_VERSION from pwaUpdate.ts
let appVersion = '1.5.1';
try {
  const pwaUpdatePath = path.resolve(__dirname, '../src/utils/pwaUpdate.ts');
  const pwaContent = fs.readFileSync(pwaUpdatePath, 'utf8');
  const match = pwaContent.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  if (match && match[1]) {
    appVersion = match[1];
  }
} catch (e) {
  console.warn('Could not read version from pwaUpdate.ts, defaulting to', appVersion);
}

// Generate / update version.json in public (and dist if exists)
const versionInfo = {
  version: appVersion,
  buildTime: Date.now(),
  releaseDate: new Date().toISOString(),
  apkUrl: `/Cinestream-v${appVersion}.apk`,
  canonicalApkUrl: '/Cinestream.apk',
  features: [
    'Universal Server 0 Direct HLS across all routes',
    'Real-time multi-device instant sync (Browser, PWA, APK)',
    'Built-in player watchdog and failover'
  ]
};

try {
  fs.writeFileSync(path.join(publicDir, 'version.json'), JSON.stringify(versionInfo, null, 2), 'utf8');
  const distDir = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distDir)) {
    fs.writeFileSync(path.join(distDir, 'version.json'), JSON.stringify(versionInfo, null, 2), 'utf8');
  }
} catch (err) {
  console.warn('Could not write version.json:', err);
}

const canonicalApkPath = path.join(publicDir, 'Cinestream.apk');
const versionedApkPath = path.join(publicDir, `Cinestream-v${appVersion}.apk`);

// If canonical Cinestream.apk exists and is a real binary APK (>1MB), synchronize to versioned file
if (fs.existsSync(canonicalApkPath) && fs.statSync(canonicalApkPath).size > 1000000) {
  const distDir = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distDir) && process.platform === 'win32') {
    try {
      const psScript = path.resolve(__dirname, 'update-apk-assets.ps1');
      if (fs.existsSync(psScript)) {
        execSync(`powershell -ExecutionPolicy Bypass -File "${psScript}" -Version "${appVersion}"`, { stdio: 'inherit' });
      }
    } catch (err) {
      console.warn('Could not inject dist assets into APK via powershell:', err);
      fs.copyFileSync(canonicalApkPath, versionedApkPath);
    }
  } else {
    fs.copyFileSync(canonicalApkPath, versionedApkPath);
  }

  // Ensure dist folder receives the finalized APK binaries
  if (fs.existsSync(distDir)) {
    try {
      fs.copyFileSync(canonicalApkPath, path.join(distDir, 'Cinestream.apk'));
      fs.copyFileSync(versionedApkPath, path.join(distDir, `Cinestream-v${appVersion}.apk`));
    } catch (err) {
      console.warn('Could not copy APK to dist:', err);
    }
  }

  // Also sync dist to android native assets directory if present
  const androidPublicAssets = path.resolve(__dirname, '../android/app/src/main/assets/public');
  if (fs.existsSync(distDir) && fs.existsSync(androidPublicAssets)) {
    try {
      console.log('Synchronizing dist assets to android/app/src/main/assets/public/...');
      fs.cpSync(distDir, androidPublicAssets, { recursive: true, force: true });
      console.log('Successfully synchronized Android native assets!');
    } catch (e) {
      console.warn('Failed to copy to android native assets:', e);
    }
  }

  console.log(`Successfully synced real APK (${(fs.statSync(canonicalApkPath).size / 1024 / 1024).toFixed(2)} MB) to Cinestream-v${appVersion}.apk and Cinestream.apk`);
} else {
  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.cinestream.app"
    android:versionCode="10406"
    android:versionName="${appVersion}">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <application
        android:label="Cinestream"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:allowBackup="true"
        android:theme="@style/AppTheme"
        android:hardwareAccelerated="true">
        <activity
            android:name="com.cinestream.app.MainActivity"
            android:exported="true"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
            android:launchMode="singleTask">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;

  const files = [
    { name: 'AndroidManifest.xml', content: manifestXml },
    { name: 'META-INF/MANIFEST.MF', content: `Manifest-Version: 1.0\nCreated-By: Cinestream Build Engine\nPackage: com.cinestream.app\nVersion: ${appVersion}\n` },
    { name: 'assets/app-info.json', content: JSON.stringify({ name: 'Cinestream', version: appVersion, channel: 'production', buildTime: new Date().toISOString() }, null, 2) },
    { name: 'res/values/strings.xml', content: '<resources><string name="app_name">Cinestream</string></resources>' },
  ];

  const apkBuffer = createZip(files);
  fs.writeFileSync(versionedApkPath, apkBuffer);
  fs.writeFileSync(canonicalApkPath, apkBuffer);
  console.log(`Generated fallback Cinestream-v${appVersion}.apk and Cinestream.apk in public folder`);
}
