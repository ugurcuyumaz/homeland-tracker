# Capture only the visible client rectangle. This script sends no game input.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$OutputFolder,
    [ValidateRange(1,300)][int]$Seconds = 20,
    [ValidateRange(1,100)][int]$Limit = 25,
    [switch]$Inspect,
    [switch]$ReadOnce,
    [switch]$Focus,
    [switch]$AllowBackground,
    [hashtable]$WindowStatus = @{}
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Read-AniimoScreenshot.ps1') -InitializeOnly
Add-Type -AssemblyName System.Drawing
if (-not ('AniimoWindow' -as [type])) {
Add-Type -ReferencedAssemblies System.Drawing.dll -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Threading;
using System.Threading.Tasks;

public static class AniimoWindow {
    internal struct Rect { public int Left, Top, Right, Bottom; }
    internal struct Point { public int X, Y; }
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] private static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] private static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll")] private static extern bool PrintWindow(IntPtr window, IntPtr dc, uint flags);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    private static int renderPending;

    private static Bitmap RenderClient(IntPtr window) {
        var previous = SetThreadDpiAwarenessContext(new IntPtr(-4));
        Bitmap bitmap = null;
        try {
            Rect bounds;
            if (!IsWindowVisible(window) || IsIconic(window) || !GetClientRect(window, out bounds) ||
                bounds.Right < 400 || bounds.Bottom < 250) return null;
            bitmap = new Bitmap(bounds.Right, bounds.Bottom);
            using (var graphics = Graphics.FromImage(bitmap)) {
                var dc = graphics.GetHdc();
                try {
                    const uint ClientOnly = 1, RenderFullContent = 2;
                    if (!PrintWindow(window, dc, ClientOnly | RenderFullContent)) return null;
                } finally { graphics.ReleaseHdc(dc); }
            }
            Rect after;
            if (IsIconic(window) || !GetClientRect(window, out after) ||
                after.Right != bounds.Right || after.Bottom != bounds.Bottom) return null;
            var rendered = bitmap;
            bitmap = null; // Ownership passes to the caller.
            return rendered;
        } finally {
            if (bitmap != null) bitmap.Dispose();
            if (previous != IntPtr.Zero) SetThreadDpiAwarenessContext(previous);
        }
    }

    public static Bitmap ReadWindowBitmap(IntPtr window) {
        if (Interlocked.CompareExchange(ref renderPending, 1, 0) != 0) return null;
        var response = new TaskCompletionSource<Bitmap>();
        ThreadPool.QueueUserWorkItem(delegate {
            try {
                var bitmap = RenderClient(window);
                if (!response.TrySetResult(bitmap) && bitmap != null) bitmap.Dispose();
            } catch (Exception error) {
                response.TrySetException(error);
            } finally { Interlocked.Exchange(ref renderPending, 0); }
        });
        // PrintWindow can block in the target application. A late frame is discarded.
        if (!response.Task.Wait(1500)) response.TrySetResult(null);
        return response.Task.Result;
    }

    public static bool IsForeground(IntPtr window) {
        return window != IntPtr.Zero && window == GetForegroundWindow() && !IsIconic(window);
    }
    public static int[] Bounds(IntPtr window) {
        if (!IsForeground(window)) return null;
        var previous = SetThreadDpiAwarenessContext(new IntPtr(-4));
        try {
            Rect bounds;
            var point = new Point();
            if (!GetClientRect(window, out bounds) || !ClientToScreen(window, ref point)) return null;
            int desktopX = GetSystemMetrics(76), desktopY = GetSystemMetrics(77);
            int desktopWidth = GetSystemMetrics(78), desktopHeight = GetSystemMetrics(79);
            if (point.X < desktopX || point.Y < desktopY ||
                point.X + bounds.Right > desktopX + desktopWidth ||
                point.Y + bounds.Bottom > desktopY + desktopHeight) return null;
            return new int[] { point.X, point.Y, bounds.Right, bounds.Bottom };
        } finally {
            if (previous != IntPtr.Zero) SetThreadDpiAwarenessContext(previous);
        }
    }
    public static void CopyClient(Bitmap bitmap, int x, int y) {
        var previous = SetThreadDpiAwarenessContext(new IntPtr(-4));
        try {
            using (var graphics = Graphics.FromImage(bitmap)) {
                graphics.CopyFromScreen(x, y, 0, 0, bitmap.Size);
            }
        } finally {
            if (previous != IntPtr.Zero) SetThreadDpiAwarenessContext(previous);
        }
    }
}
'@
}

function Save-OcrBitmap([Drawing.Bitmap]$Bitmap, [string]$Candidate) {
    $width = $Bitmap.Width
    $height = $Bitmap.Height
    $ocrMax = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
    $scale = [Math]::Min(1.0, $ocrMax / [Math]::Max($width, $height))
    if ($scale -lt 1.0) {
        $small = [Drawing.Bitmap]::new($bitmap, [int][Math]::Floor($width * $scale), [int][Math]::Floor($height * $scale))
        try { $small.Save($Candidate, [Drawing.Imaging.ImageFormat]::Png) } finally { $small.Dispose() }
    } else {
        $bitmap.Save($Candidate, [Drawing.Imaging.ImageFormat]::Png)
    }
}

function Capture-Client([IntPtr]$Window, [string]$Candidate) {
    $bounds = [AniimoWindow]::Bounds($Window)
    if ($null -eq $bounds) { return $false }
    $x, $y, $width, $height = $bounds
    if ($width -lt 400 -or $height -lt 250) { return $false }
    $bitmap = [Drawing.Bitmap]::new($width, $height, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
        [AniimoWindow]::CopyClient($bitmap, $x, $y)
        $after = [AniimoWindow]::Bounds($Window)
        if ($null -eq $after -or ($after -join ',') -ne ($bounds -join ',')) { return $false }
        Save-OcrBitmap $bitmap $Candidate
        return $true
    } finally {
        $bitmap.Dispose()
    }
}

function Find-Section([string]$Text) {
    if ($Text -match '\bWarehouse\b' -and $Text -match '\b(?:Inventory|Home materials|Batch Withdraw|Batch Sort)\b') { return 'warehouse' }
    if ($Text -match '\bAniimo Management\b' -and
        $Text -match '\b(?:Ability Distribution|Production Zone|Estimated Duration|Appearance Distribution|Batch Remove)\b') { return 'residents' }
    if ($Text -match '\b(?:RV\.?\s+Level Up|Daily Orders|Co-op Store|Level Up Conditions)\b' -or
        ($Text -match '\bRecent Visitors\b' -and $Text -match '\b(?:Furniture Shop|RV Park)\b')) { return 'targets' }
    if (($Text -match '\bHome Overview\b' -and
        $Text -match '\b(?:Production Zone|Home Management|View Details|Intelligent allocation|Formula Manage|Level [0-9]+ Facility)\b') -or
        ($Text -match '\b(?:Plot Management|Build Snapping)\b' -and $Text -match '\b(?:View Details|Recipe|Formula|Manage|Build)\b')) { return 'production' }
    if ($Text -match '\b(?:Aniimo Overview|Aniilog|Aniimo Storage)\b' -or
        ($Text -match '\bStorage\b' -and $Text -match '\b(?:Sort|Filter|Manage|CP)\b')) { return 'roster' }
    if ($Text -match '\b(?:Battle Party|Egg Heist|Core Skill|Resonance|Awakening|Potential Appraisal)\b') { return 'team' }
    return $null
}

# The menu controller needs one OCR result and the exact frame that produced it.
if ($ReadOnce) {
    $sessionId = [Diagnostics.Process]::GetCurrentProcess().SessionId
    $WindowStatus.Clear()
    $processes = @(Get-Process Aniimo -ErrorAction SilentlyContinue)
    if (!$processes.Count) { $WindowStatus.reason = 'GAME_PROCESS_NOT_FOUND'; return }
    $inSession = @($processes | Where-Object SessionId -eq $sessionId)
    if (!$inSession.Count) {
        $WindowStatus.reason = 'DIFFERENT_WINDOWS_SESSION'
        $WindowStatus.runnerSession = $sessionId
        $WindowStatus.gameSessions = @($processes.SessionId | Sort-Object -Unique)
        return
    }
    $games = @($inSession | Where-Object { $_.MainWindowTitle -eq 'Aniimo' -and $_.MainWindowHandle -ne 0 })
    if ($games.Count -ne 1) {
        $WindowStatus.reason = if ($games.Count) { 'MULTIPLE_GAME_WINDOWS' } else { 'GAME_WINDOW_NOT_FOUND' }
        return
    }
    $window = $games[0].MainWindowHandle
    if ($Focus -and -not [AniimoWindow]::IsForeground($window)) {
        if ([AniimoWindow]::IsIconic($window)) {
            [void][AniimoWindow]::ShowWindowAsync($window, 9) # SW_RESTORE
        }
        $activator = New-Object -ComObject WScript.Shell
        for ($tryFocus = 0; $tryFocus -lt 2 -and -not [AniimoWindow]::IsForeground($window); $tryFocus++) {
            [void]$activator.AppActivate($games[0].Id)
            for ($i = 0; $i -lt 8 -and -not [AniimoWindow]::IsForeground($window); $i++) {
                Start-Sleep -Milliseconds 50
            }
        }
    }
    if ([AniimoWindow]::IsIconic($window)) { $WindowStatus.reason = 'GAME_MINIMIZED'; return }
    $framePath = Join-Path $OutputFolder 'menu-frame.png'
    if ([AniimoWindow]::IsForeground($window)) {
        if (!(Capture-Client $window $framePath)) { $WindowStatus.reason = 'CLIENT_FRAME_UNAVAILABLE'; return }
        $source = 'foreground_screen'
    } elseif ($AllowBackground) {
        $bitmap = [AniimoWindow]::ReadWindowBitmap($window)
        if (!$bitmap) { $WindowStatus.reason = 'WINDOW_RENDER_UNAVAILABLE'; return }
        try { Save-OcrBitmap $bitmap $framePath } finally { $bitmap.Dispose() }
        $source = 'background_window'
    } else {
        $WindowStatus.reason = 'GAME_NOT_FOREGROUND'
        return
    }
    $reading = Read-Screenshot (Get-Item -LiteralPath $framePath)
    $reading | Add-Member -NotePropertyMembers @{ window = $window; captureSource = $source } -PassThru
    return
}

$temporary = Join-Path $OutputFolder ('candidate-' + [Guid]::NewGuid().ToString('N') + '.tmp')
$timer = [Diagnostics.Stopwatch]::StartNew()
$seen = [Collections.Generic.HashSet[string]]::new()
$attempts = 0
$foregroundSamples = 0
$kept = 0
$unclassified = 0
$lastDigest = $null
try {
    while ($timer.Elapsed.TotalSeconds -lt $Seconds -and $kept -lt $Limit) {
        $targets = @(Get-Process Aniimo -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })
        if ($targets.Count -eq 1) {
            $capturedAt = [DateTime]::UtcNow
            if (Capture-Client $targets[0].MainWindowHandle $temporary) {
                $foregroundSamples++
                $digest = (Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash.ToLowerInvariant()
                if ($digest -ne $lastDigest) {
                    $lastDigest = $digest
                    $attempts++
                    $reading = Read-Screenshot (Get-Item -LiteralPath $temporary)
                    $section = Find-Section $reading.text
                    if (-not $section) {
                        $unclassified++
                        if ($Inspect -and $reading.text.Trim().Length -ge 8) { $section = 'inspect' }
                    }
                    $signature = (($reading.text -replace '\s+',' ').Trim()).ToLowerInvariant()
                    if ($section -and $seen.Add($section + '/' + $signature)) {
                        $stamp = $capturedAt.ToString("yyyy-MM-dd'T'HH-mm-ss.fff'Z'")
                        $name = $stamp + '_' + $section + '_' + $digest.Substring(0,8) + '.png'
                        $destination = Join-Path $OutputFolder $name
                        Move-Item -LiteralPath $temporary -Destination $destination
                        $reading.file = $destination
                        $detailJson = $reading | Add-Member -NotePropertyMembers @{
                            id = $digest
                            capturedAt = $capturedAt.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'")
                            language = $engine.RecognizerLanguage.LanguageTag
                            section = $section
                        } -PassThru | ConvertTo-Json -Depth 8 -Compress
                        [IO.File]::WriteAllText($destination + '.json.tmp', $detailJson, [Text.UTF8Encoding]::new($false))
                        Move-Item -LiteralPath ($destination + '.json.tmp') -Destination ($destination + '.json')
                        $kept++
                    }
                }
            }
        }
        if ($kept -lt $Limit) { Start-Sleep -Milliseconds 650 }
    }
} finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
}
[pscustomobject]@{
    elapsedMs = $timer.ElapsedMilliseconds
    foregroundSamples = $foregroundSamples
    ocrReads = $attempts
    unclassified = $unclassified
    saved = $kept
} | ConvertTo-Json -Compress
