# Run with Windows PowerShell 5.1 (powershell.exe).
[CmdletBinding()]
param(
    [string]$Path,
    [string]$Language,
    [string]$FileNames,
    [switch]$InitializeOnly
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult, Windows.Media.Ocr, ContentType = WindowsRuntime]

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
        $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and
        $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    } | Select-Object -First 1

function Receive-WinRtResult($Operation, [Type]$ResultType) {
    $task = $asTask.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
    $task.GetAwaiter().GetResult()
}

$recognizers = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages
if ($Language) {
    $chosen = $recognizers | Where-Object LanguageTag -eq $Language | Select-Object -First 1
    if (-not $chosen) {
        throw "OCR language '$Language' is unavailable. Installed languages: $($recognizers.LanguageTag -join ', ')."
    }
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($chosen)
} else {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
}
if (-not $engine) { throw 'Windows has no usable OCR language for this user.' }

function Read-Screenshot([IO.FileInfo]$file) {
    $storageFile = Receive-WinRtResult ([Windows.Storage.StorageFile]::GetFileFromPathAsync($file.FullName)) ([Windows.Storage.StorageFile])
    $stream = Receive-WinRtResult ($storageFile.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    try {
        $decoder = Receive-WinRtResult ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $limit = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
        if ($decoder.PixelWidth -gt $limit -or $decoder.PixelHeight -gt $limit) {
            throw "Crop '$($file.Name)' to the relevant panel below the Windows OCR limit of $limit pixels per side."
        }
        $bitmap = Receive-WinRtResult ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        try {
            $result = Receive-WinRtResult ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
            [pscustomobject]@{
                file = $file.FullName
                width = $decoder.PixelWidth
                height = $decoder.PixelHeight
                text = $result.Text
                lines = @(
                    foreach ($line in $result.Lines) {
                        [pscustomobject]@{
                            text = $line.Text
                            words = @(
                                foreach ($word in $line.Words) {
                                    $box = $word.BoundingRect
                                    [pscustomobject]@{
                                        text = $word.Text
                                        x = $box.X
                                        y = $box.Y
                                        width = $box.Width
                                        height = $box.Height
                                    }
                                }
                            )
                        }
                    }
                )
            }
        } finally {
            $bitmap.Dispose()
        }
    } finally {
        $stream.Dispose()
    }
}

if ($InitializeOnly) { return }
if (-not $Path) { throw 'Provide a screenshot file or folder.' }

$supported = '.png', '.jpg', '.jpeg', '.bmp'
$item = Get-Item -LiteralPath $Path
$files = @($item)
if ($item.PSIsContainer) {
    $files = @(Get-ChildItem -LiteralPath $item.FullName -File |
        Where-Object Extension -in $supported | Sort-Object Name)
    if ($FileNames) {
        $requested = $FileNames -split ','
        $files = @($files | Where-Object Name -in $requested)
    }
}
if ($files.Count -eq 0 -or $files[0].Extension -notin $supported) {
    throw 'Provide a PNG, JPEG, or BMP file, or a folder containing those files.'
}

$frames = foreach ($file in $files) {
    try {
        Read-Screenshot $file
    } catch {
        [pscustomobject]@{
            file = $file.FullName
            error = $_.Exception.Message
        }
    }
}

[pscustomobject]@{
    language = $engine.RecognizerLanguage.LanguageTag
    images = @($frames)
} | ConvertTo-Json -Depth 8
