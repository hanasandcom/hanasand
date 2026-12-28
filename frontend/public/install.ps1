# Generated with scripts/package.sh before publication.
& {
    $ErrorActionPreference = 'Stop'
    $architecture = $env:PROCESSOR_ARCHITEW6432
    if (!$architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
    switch ($architecture) {
        'ARM64' { $arch = 'arm64'; $expected = '1c5898df51277b737f06e26a9b5b7f806fdff47d4a8e555c11424481869ebb05' }
        'AMD64' { $arch = 'amd64'; $expected = '33df99521cbd5a1e0b16f0c12e164adba271a87e8720f156186bd13c4648dbf5' }
        default { throw 'Hanasand CLI requires ARM64 or x86-64 Windows.' }
    }
    $dir = Join-Path $env:LOCALAPPDATA 'Hanasand\bin'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $binary = Join-Path $dir 'hanasand.exe'
    $tmp = Join-Path $dir ([IO.Path]::GetRandomFileName())
    try {
        $url = "https://hanasand.com/cli-releases/0.1.8/hanasand-windows-$arch.exe"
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
    Write-Host "Installed Hanasand CLI 0.1.8 in $dir"
    & $binary setup
}
