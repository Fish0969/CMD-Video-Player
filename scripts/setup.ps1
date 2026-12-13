# Checks for Node.js and FFmpeg, and offers to download what is missing.
# Everything goes into the "tools" folder of this project. Nothing is installed
# system-wide, so deleting "tools" removes it all again.

param(
    [switch]$Yes,  # Download without asking.
    [string]$NodeBase = 'https://nodejs.org/dist/latest-v24.x',
    # The FFmpeg builds of gyan.dev, from GitHub because their own site is often overloaded.
    [string]$FfmpegRelease = 'https://api.github.com/repos/GyanD/codexffmpeg/releases/latest'
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.IO.Compression.FileSystem

$OldestNode = 18
$Tools = Join-Path (Split-Path $PSScriptRoot) 'tools'

# The program from the tools folder if it is there, otherwise the one from the system.
function Find-Program($name, $folder = $name) {
    $own = Join-Path $Tools "$folder\$name.exe"
    if (Test-Path -LiteralPath $own) { return $own }
    $command = Get-Command "$name.exe" -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
}

function Get-NodeVersion($path) {
    try { if ((& $path --version) -match '^v(\d+)') { return [int]$Matches[1] } } catch { }
    return 0
}

function Confirm-Download($name, $megabytes) {
    if ($Yes) { return $true }
    $answer = Read-Host "Download $name ($megabytes MB) into this project's tools folder? [Y/N]"
    return $answer -match '^\s*y'
}

# Servers sometimes fail for a moment, so this tries again a few times.
function Get-Text($url) {
    for ($try = 1; ; $try++) {
        try { $content = (Invoke-WebRequest -Uri $url -UseBasicParsing).Content; break }
        catch {
            if ($try -ge 5) { throw 'The download page does not answer. Check your internet connection and try again later.' }
            Start-Sleep -Seconds 2
        }
    }
    if ($content -is [byte[]]) { $content = [Text.Encoding]::ASCII.GetString($content) }
    return $content
}

# Downloads a zip, checks that it is the original file, and keeps only the files we need.
function Install-Program($name, $url, $sha256, $wanted) {
    $work = Join-Path $Tools 'download'
    $zip = Join-Path $work "$name.zip"
    $ready = Join-Path $work $name
    $target = Join-Path $Tools $name
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $ready | Out-Null
    try {
        & "$env:SystemRoot\System32\curl.exe" --fail --location --retry 5 --retry-delay 2 --progress-bar --output $zip $url
        if ($LASTEXITCODE -ne 0) { throw "The download failed. Check your internet connection and try again." }

        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha256) {
            throw "The downloaded file is damaged or not the original one, so it was deleted."
        }

        $archive = [IO.Compression.ZipFile]::OpenRead($zip)
        try {
            foreach ($entry in $archive.Entries) {
                if ($wanted -contains $entry.Name) {
                    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $ready $entry.Name), $true)
                }
            }
        } finally { $archive.Dispose() }
        if (-not (Test-Path -LiteralPath (Join-Path $ready "$name.exe"))) { throw "$name.exe was not in the downloaded file." }

        if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }
        Move-Item -LiteralPath $ready -Destination $target
        Write-Host "  Done: tools\$name" -ForegroundColor Green
    } finally {
        Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function Install-Node {
    $cpu = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
    # The official list has one line per file: checksum, two spaces, file name.
    $line = (Get-Text "$NodeBase/SHASUMS256.txt") -split "`n" | Where-Object { $_ -match "node-v[\d.]+-win-$cpu\.zip\s*$" } | Select-Object -First 1
    if (-not $line) { throw 'Could not find the Node.js download.' }
    $sha256, $file = $line.Trim() -split '\s+'
    Install-Program 'node' "$NodeBase/$file" $sha256 @('node.exe', 'LICENSE')
}

function Install-Ffmpeg {
    # GitHub knows the checksum of every file: "sha256:" and 64 characters.
    $release = Get-Text $FfmpegRelease | ConvertFrom-Json
    $file = $release.assets | Where-Object { $_.name -like 'ffmpeg-*-essentials_build.zip' } | Select-Object -First 1
    if (-not $file -or $file.digest -notmatch '^sha256:([0-9a-f]{64})$') { throw 'Could not find the FFmpeg download.' }
    Install-Program 'ffmpeg' $file.browser_download_url $Matches[1] @('ffmpeg.exe', 'ffplay.exe', 'LICENSE')
}

try {
    Write-Host "Checking what CMD Video Player needs...`n"

    $node = Find-Program 'node'
    $version = if ($node) { Get-NodeVersion $node } else { 0 }
    $needsNode = $version -lt $OldestNode
    if (-not $needsNode) { Write-Host "Node.js: OK (version $version)" -ForegroundColor Green }
    elseif ($node) { Write-Host "Node.js: too old (version $version, needs $OldestNode or newer)" -ForegroundColor Yellow }
    else { Write-Host 'Node.js: missing (needed for everything)' -ForegroundColor Yellow }

    # ffplay comes with FFmpeg and plays the sound.
    $ffmpeg = Find-Program 'ffmpeg'
    $needsFfmpeg = -not ($ffmpeg -and (Find-Program 'ffplay' 'ffmpeg'))
    if (-not $needsFfmpeg) { Write-Host 'FFmpeg: OK' -ForegroundColor Green }
    elseif ($ffmpeg) { Write-Host 'FFmpeg: ffplay is missing, so videos have no sound' -ForegroundColor Yellow }
    else { Write-Host 'FFmpeg: missing (needed for playing videos, not for the tests)' -ForegroundColor Yellow }
    Write-Host ''

    $getNode = $false
    $getFfmpeg = $false
    if ($needsNode -and $needsFfmpeg) {
        Write-Host "What should be downloaded into this project's tools folder?"
        Write-Host '  1 = both (150 MB)'
        Write-Host '  2 = only Node.js (36 MB), enough for the tests'
        Write-Host '  3 = only FFmpeg (114 MB)'
        Write-Host '  0 = nothing'
        $choice = if ($Yes) { '1' } else { (Read-Host 'Type 1, 2, 3 or 0 and press Enter').Trim() }
        $getNode = $choice -in '1', '2'
        $getFfmpeg = $choice -in '1', '3'
    } elseif ($needsNode) {
        $getNode = Confirm-Download 'Node.js' 36
    } elseif ($needsFfmpeg) {
        $getFfmpeg = Confirm-Download 'FFmpeg' 114
    }
    if ($getNode) { Write-Host 'Downloading Node.js ...'; Install-Node; $needsNode = $false }
    if ($getFfmpeg) { Write-Host 'Downloading FFmpeg ...'; Install-Ffmpeg; $needsFfmpeg = $false }

    Write-Host ''
    if ($needsNode) {
        Write-Host 'Nothing can run without Node.js. Start setup again when you want to get it.' -ForegroundColor Yellow
        exit 1
    }
    if ($needsFfmpeg) { Write-Host 'Ready for the tests! Try this: test eye' -ForegroundColor Cyan }
    else { Write-Host 'Ready! Open play.cmd and drop a video into the window.' -ForegroundColor Cyan }
} catch {
    Write-Host "`nSetup stopped: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
