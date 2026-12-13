# Run locally from PowerShell with JDK keytool and GitHub CLI installed.
# The keystore is created outside the repository. No passwords in command arguments.
param([string]$KeyDirectory = (Join-Path $HOME "HarmonogramSigning"))
$ErrorActionPreference = 'Stop'
$repo = 'MarixMyrthan/harmonogram-grania'
$alias = 'grania'
Get-Command keytool, gh -ErrorAction Stop | Out-Null
& gh auth status
if ($LASTEXITCODE -ne 0) { throw 'Run gh auth login first.' }
$null = New-Item -ItemType Directory -Force -Path $KeyDirectory
$keyPath = Join-Path $KeyDirectory "$alias.p12"
if (-not (Test-Path -LiteralPath $keyPath)) {
    & keytool -genkeypair -v -keystore $keyPath -storetype PKCS12 -keyalg RSA -keysize 3072 -validity 10000 -alias $alias
    if ($LASTEXITCODE -ne 0) { throw 'Key generation failed.' }
}
Write-Host "Using $keyPath. Back up this key and password before distribution."
& keytool -list -keystore $keyPath -alias $alias
if ($LASTEXITCODE -ne 0) { throw 'Cannot verify key alias.' }
$confirmation = Read-Host "Type $alias to upload this key as repository secrets"
if ($confirmation -cne $alias) { throw 'Cancelled.' }
$password = Read-Host 'PKCS12 password (same for store and key)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    # Verify the exact password entered for CI and calculate the public certificate hash.
    $certificatePath = [IO.Path]::GetTempFileName()
    $previousPassword = [Environment]::GetEnvironmentVariable('HARMONOGRAM_KEYTOOL_PASSWORD', 'Process')
    try {
        [Environment]::SetEnvironmentVariable('HARMONOGRAM_KEYTOOL_PASSWORD', $plain, 'Process')
        & keytool -exportcert -keystore $keyPath -storetype PKCS12 -alias $alias -storepass:env HARMONOGRAM_KEYTOOL_PASSWORD -file $certificatePath
        if ($LASTEXITCODE -ne 0) { throw 'Incorrect password or key alias.' }
        $fingerprint = (Get-FileHash -LiteralPath $certificatePath -Algorithm SHA256).Hash.ToLowerInvariant()
    } finally {
        [Environment]::SetEnvironmentVariable('HARMONOGRAM_KEYTOOL_PASSWORD', $previousPassword, 'Process')
        Remove-Item -LiteralPath $certificatePath -Force -ErrorAction SilentlyContinue
    }
    # Read all pages through the API; gh variable list has no --limit flag.
    $variablesJson = & gh api --paginate "repos/$repo/actions/variables?per_page=100" --jq '.variables[] | select(.name == "ANDROID_SIGNER_SHA256")'
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read repository variables; no secrets uploaded.' }
    $existing = @()
    if ($variablesJson) { $existing = @($variablesJson | ConvertFrom-Json) }
    if ($existing.Count -gt 0 -and $existing[0].value.ToLowerInvariant().Replace(':','') -ne $fingerprint) {
        throw 'Different release certificate already approved. Restore the original key; no secrets uploaded.'
    }
    Write-Host "Release certificate SHA-256: $fingerprint"
    if ($existing.Count -eq 0) {
        & gh variable set ANDROID_SIGNER_SHA256 --body $fingerprint --repo $repo
        if ($LASTEXITCODE -ne 0) { throw 'Cannot approve release certificate.' }
    }
    $values = @{
        ANDROID_KEYSTORE_BASE64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($keyPath))
        ANDROID_KEYSTORE_PASSWORD = $plain
        ANDROID_KEY_ALIAS = $alias
        ANDROID_KEY_PASSWORD = $plain
    }
    foreach ($name in $values.Keys) {
        $values[$name] | & gh secret set $name --repo $repo
        if ($LASTEXITCODE -ne 0) { throw "Failed to configure $name. Rerun with the same key." }
    }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $plain = $null
    $values = $null
    $password.Dispose()
}
Write-Host 'Secrets configured. Run the Android workflow again on mobile.'
