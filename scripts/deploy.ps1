# Deploy helper: loads Cloudflare creds from .env into the environment (values never printed)
# and runs `npm run deploy` (= wrangler pages deploy dist). Does NOT read/echo secret values.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) { Write-Error ".env not found at $envFile"; exit 1 }

foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*#') { continue }
  if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
    $name = $matches[1]
    $val  = $matches[2].Trim().Trim('"').Trim("'")
    if ($name -in @('CLOUDFLARE_API_KEY','CLOUDFLARE_EMAIL','CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID')) {
      Set-Item -Path "Env:$name" -Value $val
    }
  }
}

# Wrangler needs Node >= 22; the machine default is v20. Prefer nvm's v22 if present.
$node22 = 'C:\Users\jimmy\AppData\Local\nvm\v22.23.0'
if (Test-Path (Join-Path $node22 'node.exe')) {
  $env:PATH = "$node22;$env:PATH"
}
Write-Output "node: $(node --version)"

$hasKey   = [bool]$env:CLOUDFLARE_API_KEY -or [bool]$env:CLOUDFLARE_API_TOKEN
$hasEmail = [bool]$env:CLOUDFLARE_EMAIL
Write-Output "creds loaded: api=$hasKey email=$hasEmail"
if (-not $hasKey) { Write-Error "No CLOUDFLARE_API_KEY / CLOUDFLARE_API_TOKEN in .env"; exit 1 }

Write-Output "=== building ==="
npm run build
if ($LASTEXITCODE -ne 0) { Write-Error "build failed"; exit $LASTEXITCODE }

Write-Output "=== deploying (wrangler pages deploy dist) ==="
npm run deploy
exit $LASTEXITCODE
