param(
    [string]$BuildTools = 'work/android-sdk/build-tools/android-15',
    [string]$PlatformJar = 'work/android-sdk/platform/android-35/android.jar',
    [string]$Output = 'outputs/NorthLex-v0.1.13.apk',
    [string]$SigningKey = 'work/android-build/word-pocket-dev.p12'
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}

$projectPath = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $projectPath
try {
    $scratch = 'work/android-build'
    $classes = "$scratch/classes"
    $dex = "$scratch/dex"
    $resources = "$scratch/resources.zip"
    $unsigned = "$scratch/unsigned.apk"
    $aligned = "$scratch/aligned.apk"
    $developmentKey = $SigningKey
    New-Item -ItemType Directory -Force -Path $classes, $dex, (Split-Path -Parent $Output) | Out-Null
    if (-not (Test-Path -LiteralPath $PlatformJar -PathType Leaf)) { throw "Android platform jar not found: $PlatformJar" }
    if (-not (Test-Path -LiteralPath 'app/src/main/assets/book-annotations.mjs' -PathType Leaf)) {
        throw 'Missing application asset: book-annotations.mjs'
    }
    foreach ($tool in 'aapt2.exe', 'd8.bat', 'zipalign.exe', 'apksigner.bat') {
        if (-not (Test-Path -LiteralPath "$BuildTools/$tool" -PathType Leaf)) { throw "Android build tool not found: $BuildTools/$tool" }
    }

    Invoke-Checked "$BuildTools/aapt2.exe" @('compile', '--dir', 'app/src/main/res', '-o', $resources)
    Invoke-Checked "$BuildTools/aapt2.exe" @('link', '--auto-add-overlay', '-I', $PlatformJar, '--manifest', 'app/src/main/AndroidManifest.xml',
        '-R', $resources, '-A', 'app/src/main/assets', '-o', $unsigned)
    Invoke-Checked 'javac.exe' @('--release', '8', '-encoding', 'UTF-8', '-classpath', $PlatformJar,
        '-d', $classes, 'app/src/main/java/com/wordpocket/app/MainActivity.java')
    Invoke-Checked 'jar.exe' @('--create', '--file', "$scratch/classes.jar", '-C', $classes, '.')
    Invoke-Checked "$BuildTools/d8.bat" @('--release', '--lib', $PlatformJar, '--min-api', '26', '--output', $dex, "$scratch/classes.jar")
    Invoke-Checked 'jar.exe' @('--update', '--file', $unsigned, '-C', $dex, 'classes.dex')
    Invoke-Checked "$BuildTools/zipalign.exe" @('-p', '-f', '4', $unsigned, $aligned)
    if (-not (Test-Path -LiteralPath $developmentKey)) {
        Invoke-Checked 'keytool.exe' @('-genkeypair', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
            '-storetype', 'PKCS12', '-keystore', $developmentKey, '-alias', 'word-pocket-local', '-storepass', 'android',
            '-dname', 'CN=NorthLex Local Build')
    }
    Invoke-Checked "$BuildTools/apksigner.bat" @('sign', '--ks', $developmentKey, '--ks-key-alias', 'word-pocket-local',
        '--ks-pass', 'pass:android', '--v4-signing-enabled', 'false', '--out', $Output, $aligned)
    Invoke-Checked "$BuildTools/apksigner.bat" @('verify', '--verbose', $Output)
    Get-Item -LiteralPath $Output | Select-Object FullName, Length
} finally {
    Pop-Location
}
