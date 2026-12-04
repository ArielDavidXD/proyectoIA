# Despliegue en Render (plan gratuito) en un comando.
# Requiere: render login (o RENDER_API_KEY) y un remoto git origin válido.
$ErrorActionPreference = 'Stop'

if (-not (Get-Command render -ErrorAction SilentlyContinue)) {
  throw "Instala el CLI de Render: winget install render.cli"
}
if (-not (git remote get-url origin 2>$null)) {
  throw "Este directorio necesita un remoto 'origin' apuntando a GitHub/GitLab/Bitbucket."
}

Write-Host "Creando Blueprint desde render.yaml..."
$raw = render ea blueprints create --output json 2>&1
$text = ($raw | Out-String).Trim()
$id = $null
try {
  $parsed = $text | ConvertFrom-Json
  $id = $parsed.id
} catch {
  $match = [regex]::Match($text, 'exs-[0-9a-z]{20}')
  if ($match.Success) { $id = $match.Value }
}
if (-not $id) {
  Write-Host $text
  throw "No se pudo obtener el ID del Blueprint. Revisa el resultado y ejecuta: render ea blueprints approve <ID>"
}

Write-Host "Aprobando Blueprint $id ..."
render ea blueprints approve $id --confirm
Write-Host "Despliegue solicitado. URL disponible en el Dashboard de Render."
