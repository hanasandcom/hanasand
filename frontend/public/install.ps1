# Generated with scripts/package.sh before publication.
& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    $architecture = $env:PROCESSOR_ARCHITEW6432
    if (!$architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
    switch ($architecture) {
        'ARM64' { $arch = 'arm64'; $expected = '767fca533b8c467bf44874fe48df5f3a904679929e561fc736c261ea59fcad4c' }
        'AMD64' { $arch = 'amd64'; $expected = '9ef063d7f35b4ec8c53aff4863f254ff9b4ab9946b83126427fd3a526c1725ac' }
        default { throw 'Hanasand CLI requires ARM64 or x86-64 Windows.' }
    }
    $dir = Join-Path $env:LOCALAPPDATA 'Hanasand\bin'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $binary = Join-Path $dir 'hanasand.exe'
    $firstInstall = !(Test-Path -LiteralPath $binary)
    $tmp = Join-Path $dir ([IO.Path]::GetRandomFileName() + '.exe')
    try {
        $url = "https://hanasand.com/cli-releases/0.1.85/hanasand-windows-$arch.exe"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp
        if ((Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash -ne $expected) {
            throw 'Hanasand CLI checksum failed. Installation stopped.'
        }
        if ((& $tmp --version) -ne '0.1.85') { throw 'Hanasand CLI failed its startup check.' }
        if ($firstInstall) {
            [IO.File]::Move($tmp, $binary)
        } else {
            $backup = "$tmp.previous"
            [IO.File]::Replace($tmp, $binary, $backup)
            Remove-Item -LiteralPath $backup -ErrorAction SilentlyContinue
        }
    } finally {
        Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
    }
    $chat = Join-Path $dir 'chat.cmd'
    if (!(Test-Path -LiteralPath $chat)) {
        Set-Content -LiteralPath $chat -Encoding Ascii -Value '@"%~dp0hanasand.exe" %*'
    }
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    if (($userPath -split ';') -notcontains $dir) {
        [Environment]::SetEnvironmentVariable('Path', "$dir;$userPath", 'User')
    }
    if (($env:Path -split ';') -notcontains $dir) { $env:Path = "$dir;$env:Path" }
    if ($env:HANASAND_NO_START -eq '1') { return }
    if ($firstInstall) { & $binary setup } else { & $binary }
}
