# Generated with scripts/package.sh before publication.
& {
    $ErrorActionPreference = 'Stop'
    $architecture = $env:PROCESSOR_ARCHITEW6432
    if (!$architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
    switch ($architecture) {
        'ARM64' { $arch = 'arm64'; $expected = '7f5d5ef5bfd2b7cb8ff1aed12d2791c88356b153b545619910e998fb680ff5e0' }
        'AMD64' { $arch = 'amd64'; $expected = '8358230d32946e1ea1021f3ef5c8b2992a92c29ccdedd8345dc54c025a5bdd5a' }
        default { throw 'Hanasand CLI requires ARM64 or x86-64 Windows.' }
    }
    $dir = Join-Path $env:LOCALAPPDATA 'Hanasand\bin'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $binary = Join-Path $dir 'hanasand.exe'
    $firstInstall = !(Test-Path -LiteralPath $binary)
    $tmp = Join-Path $dir ([IO.Path]::GetRandomFileName())
    try {
        $url = "https://hanasand.com/cli-releases/0.1.83/hanasand-windows-$arch.exe"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp
        if ((Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash -ne $expected) {
            throw 'Hanasand CLI checksum failed. Installation stopped.'
        }
        Move-Item -LiteralPath $tmp -Destination $binary -Force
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
    $env:Path = "$dir;$env:Path"
    if ($firstInstall) { & $binary setup } else { & $binary }
}
