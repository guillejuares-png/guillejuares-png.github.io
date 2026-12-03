# Tarea diaria: descarga y procesa la planilla de CAFCI.
# La ejecuta el Programador de tareas de Windows ("Web corto plazo - CAFCI diario").
# Deja todo anotado en datos\cafci\registro.log.

$ErrorActionPreference = 'Continue'
$raiz = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$registro = Join-Path $raiz 'datos\cafci\registro.log'
$env:Path = "C:\Program Files\nodejs;" + $env:Path
$env:npm_config_update_notifier = 'false'  # sin avisos de versiones nuevas de npm en el registro

function Escribir-Registro([string]$texto) {
  $linea = "{0}  {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $texto
  Add-Content -Path $registro -Value $linea -Encoding UTF8
}

Set-Location $raiz
Escribir-Registro '--- Inicio'
$salida = & cmd.exe /c "npm run datos 2>&1"
$codigo = $LASTEXITCODE
foreach ($l in $salida) { if ($l -and $l -notmatch '^\s*>|^\s*$') { Escribir-Registro "    $l" } }
if ($codigo -eq 0) { Escribir-Registro '--- OK' } else { Escribir-Registro "--- ERROR (codigo $codigo)" }

# Mantener el registro corto: últimas 2000 líneas
$lineas = Get-Content $registro -Encoding UTF8
if ($lineas.Count -gt 2000) { $lineas | Select-Object -Last 2000 | Set-Content $registro -Encoding UTF8 }
exit $codigo
