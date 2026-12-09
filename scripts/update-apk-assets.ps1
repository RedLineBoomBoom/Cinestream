param(
    [string]$Version = ""
)

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$rootPath = Split-Path -Parent $PSScriptRoot
$distPath = Join-Path $rootPath "dist"
$publicDir = Join-Path $rootPath "public"
$apkPath = Join-Path $publicDir "Cinestream.apk"
$androidPublicAssets = Join-Path $rootPath "android\app\src\main\assets\public"
$androidResDir = Join-Path $rootPath "android\app\src\main\res"

if (-not $Version) {
    $pwaPath = Join-Path $rootPath "src\utils\pwaUpdate.ts"
    if (Test-Path $pwaPath) {
        $content = Get-Content $pwaPath -Raw
        if ($content -match "APP_VERSION\s*=\s*['""]([^'""]+)['""]") {
            $Version = $matches[1]
        }
    }
}
if (-not $Version) { $Version = "1.5.1" }

$versionedApkPath = Join-Path $publicDir "Cinestream-v$Version.apk"

if (-not (Test-Path $apkPath)) {
    Write-Error "APK file not found: $apkPath"
    exit 1
}

Write-Host "Opening APK for updating ($Version): $apkPath"
$archive = [System.IO.Compression.ZipFile]::Open($apkPath, [System.IO.Compression.ZipArchiveMode]::Update)

# 1. Collect and remove all old entries inside assets/public/
$entriesToRemove = @()
foreach ($entry in $archive.Entries) {
    if ($entry.FullName.StartsWith("assets/public/")) {
        $entriesToRemove += $entry
    }
}

Write-Host "Removing $($entriesToRemove.Count) old assets/public/ entries..."
foreach ($entry in $entriesToRemove) {
    $entry.Delete()
}

# 2. Add fresh files from dist
$distFiles = Get-ChildItem -Path $distPath -Recurse -File
Write-Host "Adding $($distFiles.Count) files from dist/ into assets/public/..."

foreach ($file in $distFiles) {
    # Skip any apk files if they were copied into dist
    if ($file.Extension -eq ".apk") { continue }
    
    $relative = $file.FullName.Substring($distPath.Length + 1).Replace("\", "/")
    $zipEntryName = "assets/public/$relative"
    
    $newEntry = $archive.CreateEntry($zipEntryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $entryStream = $newEntry.Open()
    $fileStream = [System.IO.File]::OpenRead($file.FullName)
    $fileStream.CopyTo($entryStream)
    $fileStream.Dispose()
    $entryStream.Dispose()
}

# 2b. Replace Android launcher icons and splash screens with latest Cinestream Nova branding
if (Test-Path $androidResDir) {
    $resReplacements = @{}
    $dpis = @("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi")
    $launcherFiles = @("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png")

    foreach ($dpi in $dpis) {
        foreach ($img in $launcherFiles) {
            $localFile = Join-Path $androidResDir "mipmap-$dpi\$img"
            if (Test-Path $localFile) {
                $resReplacements["res/mipmap-$dpi-v4/$img"] = $localFile
            }
        }
        foreach ($orient in @("land", "port")) {
            $localSplash = Join-Path $androidResDir "drawable-$orient-$dpi\splash.png"
            if (Test-Path $localSplash) {
                $resReplacements["res/drawable-$orient-$dpi-v4/splash.png"] = $localSplash
            }
        }
    }

    $baseSplash = Join-Path $androidResDir "drawable\splash.png"
    if (Test-Path $baseSplash) {
        $resReplacements["res/drawable/splash.png"] = $baseSplash
    }

    if ($resReplacements.Count -gt 0) {
        $resToRemove = @()
        foreach ($entry in $archive.Entries) {
            if ($resReplacements.ContainsKey($entry.FullName)) {
                $resToRemove += $entry
            }
        }
        Write-Host "Updating $($resReplacements.Count) Android branding resources (icons & splash) inside APK..."
        foreach ($entry in $resToRemove) {
            $entry.Delete()
        }
        foreach ($zipEntryName in $resReplacements.Keys) {
            $localPath = $resReplacements[$zipEntryName]
            $newEntry = $archive.CreateEntry($zipEntryName, [System.IO.Compression.CompressionLevel]::Optimal)
            $entryStream = $newEntry.Open()
            $fileStream = [System.IO.File]::OpenRead($localPath)
            $fileStream.CopyTo($entryStream)
            $fileStream.Dispose()
            $entryStream.Dispose()
        }
    }
}

$archive.Dispose()
Write-Host "Successfully updated $apkPath with fresh dist web assets!"

# 3. Synchronize to versioned APK
Copy-Item -Path $apkPath -Destination $versionedApkPath -Force
Write-Host "Successfully synchronized to $versionedApkPath (Size: $((Get-Item $versionedApkPath).Length / 1MB) MB)"

# 4. Synchronize dist into android/app/src/main/assets/public/ if it exists
if (Test-Path $androidPublicAssets) {
    Write-Host "Syncing dist/ to android/app/src/main/assets/public/..."
    Copy-Item -Path "$distPath\*" -Destination $androidPublicAssets -Recurse -Force
    Write-Host "Successfully synced Android native assets!"
}
