Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$distPath = "D:\CODING\Streaming\dist"
$apkPath = "D:\CODING\Streaming\public\Cinestream.apk"
$versionedApkPath = "D:\CODING\Streaming\public\Cinestream-v1.5.0.apk"

if (-not (Test-Path $apkPath)) {
    Write-Error "APK file not found: $apkPath"
    exit 1
}

Write-Host "Opening APK for updating: $apkPath"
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

$archive.Dispose()
Write-Host "Successfully updated $apkPath with fresh dist web assets!"

# Synchronize to versioned APK
Copy-Item -Path $apkPath -Destination $versionedApkPath -Force
Write-Host "Successfully synchronized to $versionedApkPath (Size: $((Get-Item $versionedApkPath).Length / 1MB) MB)"
