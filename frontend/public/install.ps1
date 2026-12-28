# Generated with scripts/package.sh before publication.
& {
    $ErrorActionPreference = 'Stop'
    $architecture = $env:PROCESSOR_ARCHITEW6432
    if (!$architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
    switch ($architecture) {
        'ARM64' { $arch = 'arm64'; $expected = '08584875d0d54fa71d8ec2e9f3de7e7bd1985482b38b97d7fff5e926e539775f' }
        'AMD64' { $arch = 'amd64'; $expected = 'f1e87aa0206eeab58568fc489c8ba729cfaf0170ed3fc319b4a28b848c76edba' }
        default { throw 'Hanasand CLI requires ARM64 or x86-64 Windows.' }
    }
    $dir = Join-Path $env:LOCALAPPDATA 'Hanasand\bin'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $binary = Join-Path $dir 'hanasand.exe'
    $firstInstall = !(Test-Path -LiteralPath $binary)
    $tmp = Join-Path $dir ([IO.Path]::GetRandomFileName())
    try {
        $url = "https://hanasand.com/cli-releases/0.1.43/hanasand-windows-$arch.exe"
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
