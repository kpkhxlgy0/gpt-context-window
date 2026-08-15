#Requires -Version 7.0

$ErrorActionPreference = "Stop"

function Assert-Equal
{
    param($Actual, $Expected, [string] $Message)
    if ($Actual -ne $Expected) { throw "$Message. Expected '$Expected', received '$Actual'." }
}

function Invoke-EntryPoint
{
    param([string] $Path, [string[]] $Arguments = @())
    $output = & $script:PwshPath -NoProfile -File $Path @Arguments 2>&1
    return [pscustomobject] @{
        ExitCode = $LASTEXITCODE
        Text = $output -join [Environment]::NewLine
    }
}

function Should-Throw
{
    param([scriptblock] $Action, [string] $Pattern)
    try
    {
        & $Action
        throw "Expected action to throw: $Pattern"
    }
    catch
    {
        if ($_.Exception.Message -notmatch $Pattern) { throw }
    }
}

$repositoryRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$modulePath = Join-Path $repositoryRoot "scripts/TweakLink.psm1"
$injectPath = Join-Path $repositoryRoot "Inject-ClaudePlusPlus.ps1"
$uninjectPath = Join-Path $repositoryRoot "Uninject-ClaudePlusPlus.ps1"
$script:PwshPath = (Get-Process -Id $PID).Path
$root = Join-Path ([System.IO.Path]::GetTempPath()) (
    "gpt-context-window-link-tests-" + [guid]::NewGuid().ToString("N"))
$originalAppData = $env:APPDATA

try
{
    $env:APPDATA = Join-Path $root "AppData/Roaming"
    $linkPath = Join-Path $env:APPDATA "claude-plusplus/tweaks/com.kpk.gpt-context-window"
    $sibling = Join-Path $env:APPDATA "claude-plusplus/tweaks/keep.txt"
    Import-Module $modulePath -Force

    Assert-Equal (Get-TweakLinkState $linkPath $repositoryRoot).Status "Missing" "Missing state"
    $injectCheck = Invoke-EntryPoint $injectPath @("-CheckOnly")
    Assert-Equal $injectCheck.ExitCode 0 "Inject check exit code"
    if ($injectCheck.Text -notmatch "Status: LinkRequired") { throw "Inject check status: $($injectCheck.Text)" }
    if (Test-Path -LiteralPath $linkPath) { throw "Inject -CheckOnly mutated the live link." }
    $uninjectCheck = Invoke-EntryPoint $uninjectPath @("-CheckOnly")
    Assert-Equal $uninjectCheck.ExitCode 0 "Uninject check exit code"
    if ($uninjectCheck.Text -notmatch "Status: NotInjected") { throw "Uninject check status: $($uninjectCheck.Text)" }

    $changed = Set-TweakJunction $linkPath $repositoryRoot
    Assert-Equal $changed $true "Initial junction creation"
    Assert-Equal (Get-TweakLinkState $linkPath $repositoryRoot).Status "Current" "Current state"
    Assert-Equal (Set-TweakJunction $linkPath $repositoryRoot) $false "Idempotent junction creation"

    $wrongTarget = Join-Path $root "wrong-target"
    New-Item -ItemType Directory -Path $wrongTarget -Force | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $wrongTarget "sentinel.txt"), "keep")
    Remove-TweakLink $linkPath | Out-Null
    New-Item -ItemType Junction -Path $linkPath -Target $wrongTarget | Out-Null
    Assert-Equal (Get-TweakLinkState $linkPath $repositoryRoot).Status "WrongTarget" "Wrong target state"
    Assert-Equal (Set-TweakJunction $linkPath $repositoryRoot) $true "Wrong target replacement"
    Assert-Equal (Get-TweakLinkState $linkPath $repositoryRoot).Status "Current" "Replaced junction state"
    if (!(Test-Path -LiteralPath (Join-Path $wrongTarget "sentinel.txt") -PathType Leaf))
    {
        throw "Replacing a wrong-target junction modified its target."
    }

    Remove-TweakLink $linkPath | Out-Null
    New-Item -ItemType Directory -Path $linkPath -Force | Out-Null
    $directorySentinel = Join-Path $linkPath "keep.txt"
    [System.IO.File]::WriteAllText($directorySentinel, "keep")
    Assert-Equal (Get-TweakLinkState $linkPath $repositoryRoot).Status "Unsafe" "Real directory state"
    Should-Throw { Set-TweakJunction $linkPath $repositoryRoot } "real directory"
    Should-Throw { Remove-TweakLink $linkPath } "real directory"
    $blockedInject = Invoke-EntryPoint $injectPath @("-CheckOnly")
    Assert-Equal $blockedInject.ExitCode 2 "Blocked inject exit code"
    if (!(Test-Path -LiteralPath $directorySentinel -PathType Leaf))
    {
        throw "Blocked inject changed a real directory."
    }
    Remove-Item -LiteralPath $linkPath -Recurse -Force

    $symbolicTarget = Join-Path $root "symbolic-target"
    New-Item -ItemType Directory -Path $symbolicTarget -Force | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $symbolicTarget "keep.txt"), "keep")
    New-Item -ItemType SymbolicLink -Path $linkPath -Target $symbolicTarget | Out-Null
    Assert-Equal (Get-TweakLinkState $linkPath $repositoryRoot).Status "Unsafe" "Symbolic link state"
    $blockedUninject = Invoke-EntryPoint $uninjectPath @("-CheckOnly")
    Assert-Equal $blockedUninject.ExitCode 2 "Blocked uninject exit code"
    if ((Get-Item -LiteralPath $linkPath -Force).LinkType -ne "SymbolicLink")
    {
        throw "Blocked uninject replaced a symbolic link."
    }
    Remove-Item -LiteralPath $linkPath -Force

    Set-TweakJunction $linkPath $repositoryRoot | Out-Null
    [System.IO.File]::WriteAllText($sibling, "keep")
    $uninjectApply = Invoke-EntryPoint $uninjectPath
    Assert-Equal $uninjectApply.ExitCode 0 "Uninject apply exit code"
    if (Test-Path -LiteralPath $linkPath) { throw "Uninject left the Tweak junction behind." }
    if (!(Test-Path -LiteralPath $sibling -PathType Leaf)) { throw "Uninject removed a sibling file." }
    if (!(Test-Path -LiteralPath $repositoryRoot -PathType Container)) { throw "Uninject removed the source tree." }
}
finally
{
    $env:APPDATA = $originalAppData
    if (Test-Path -LiteralPath $linkPath)
    {
        $item = Get-Item -LiteralPath $linkPath -Force
        if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0)
        {
            Remove-Item -LiteralPath $linkPath -Force
        }
    }
    $tempRoot = [System.IO.Path]::GetFullPath($root)
    $systemTemp = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
    if ($tempRoot.StartsWith($systemTemp, [System.StringComparison]::OrdinalIgnoreCase) -and
        (Test-Path -LiteralPath $tempRoot))
    {
        Remove-Item -LiteralPath $tempRoot -Recurse -Force
    }
}

Write-Host "PASS GPT Context Window Junction safety"
