param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Read-Local($Url) {
    try {
        $body = & curl.exe --silent --fail --noproxy '*' --max-time 2 $Url
        if ($LASTEXITCODE -eq 0) { $body -join "`n" }
    } catch { $null }
}

function Test-Frontend($Url) {
    (Read-Local "$Url/") -match '<title>DataToolHub'
}

function Test-Backend($Url) {
    $body = Read-Local "$Url/api/health"
    if (!$body) { return $false }
    try {
        $health = $body | ConvertFrom-Json
        $health.status -eq 'ok' -and $null -ne $health.max_file_mb -and $null -ne $health.temp_ttl_seconds
    } catch { $false }
}

function Test-Port($Port) {
    foreach ($address in @('127.0.0.1', '::1')) {
        $client = [System.Net.Sockets.TcpClient]::new()
        try {
            $task = $client.ConnectAsync([System.Net.IPAddress]::Parse($address), $Port)
            if ($task.Wait(200) -and $client.Connected) { return $true }
        } catch {
        } finally { $client.Dispose() }
    }
    $false
}

try {
    $frontend = 'http://localhost:5173'
    $backend = 'http://localhost:8000'
    $runningFrontend = Test-Frontend $frontend
    $runningBackend = Test-Backend $backend
    if (!$runningBackend -and (Test-Port 8000)) {
        throw 'Cong 8000 dang duoc ung dung khac su dung. Hay giai phong cong 8000 de khoi dong backend.'
    }
    if (!$runningFrontend -and (Test-Port 5173)) {
        foreach ($port in 5174..5190) {
            $candidate = "http://localhost:$port"
            if (!(Test-Port $port) -or (Test-Frontend $candidate)) {
                $frontend = $candidate
                $runningFrontend = Test-Frontend $candidate
                break
            }
        }
        if ($frontend -eq 'http://localhost:5173') { throw 'Khong tim thay cong frontend trong khoang 5173-5190.' }
        Write-Host "Cong 5173 dang ban. Su dung $frontend."
    }
    if (!$runningBackend) {
        Start-Process cmd.exe -WorkingDirectory (Join-Path $root 'backend') -WindowStyle Hidden -ArgumentList '/c', '.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000'
    } else { Write-Host 'Dang dung lai backend DataToolHub.' }
    if (!$runningFrontend) {
        $port = ([uri]$frontend).Port
        if ($port -ne 5173) {
            $env:DATATOOLHUB_LOCAL_API = 'http://127.0.0.1:8000'
            $env:VITE_DATATOOLHUB_PROXY = '1'
        }
        Start-Process cmd.exe -WorkingDirectory (Join-Path $root 'frontend') -WindowStyle Hidden -ArgumentList '/c', "npm run dev -- --port $port --strictPort"
    } else { Write-Host 'Dang dung lai frontend DataToolHub.' }
    for ($attempt = 0; $attempt -lt 25; $attempt++) {
        if ((Test-Frontend $frontend) -and (Test-Backend $backend)) {
            Write-Host "DataToolHub: $frontend"
            if (!$NoBrowser) { Start-Process $frontend }
            exit 0
        }
        Start-Sleep -Milliseconds 400
    }
    throw "Khong the khoi dong DataToolHub tai $frontend. Kiem tra frontend va backend."
} catch {
    Write-Host "[LOI] $($_.Exception.Message)"
    exit 1
}
