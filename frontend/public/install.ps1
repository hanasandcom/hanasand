# Generated with scripts/package.sh before publication.
& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    $architecture = $env:PROCESSOR_ARCHITEW6432
    if (!$architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
    switch ($architecture) {
        'ARM64' { $arch = 'arm64'; $expected = 'bc03d276d5d211cbd828eb5e02bafd292e80be0b573a8c5a99d1babe4d11a672' }
        'AMD64' { $arch = 'amd64'; $expected = '5bd1299bc01b2f52ae0b4d136095611420e918fad8754f74e94ade955fabd61b' }
        default { throw 'Hanasand CLI requires ARM64 or x86-64 Windows.' }
    }
    $dir = Join-Path $env:LOCALAPPDATA 'Hanasand\bin'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $binary = Join-Path $dir 'hanasand.exe'
    $firstInstall = !(Test-Path -LiteralPath $binary)
    $tmp = Join-Path $dir ([IO.Path]::GetRandomFileName() + '.exe')
    try {
        $url = "https://hanasand.com/cli-releases/0.1.105/hanasand-windows-$arch.exe"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp
        if ((Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash -ne $expected) {
            throw 'Hanasand CLI checksum failed. Installation stopped.'
        }
        if ((& $tmp --version) -ne '0.1.105') { throw 'Hanasand CLI failed its startup check.' }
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
