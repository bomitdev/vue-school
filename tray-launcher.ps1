# Vue-School Windows System Tray Launcher
# Starts Backend (port 3333) and Frontend (port 5179) silently in the background

$ErrorActionPreference = 'SilentlyContinue'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Prevent duplicate tray instances
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, 'Global\VueSchoolTrayLauncherMutex', [ref]$createdNew)
if (-not $createdNew) {
    [System.Windows.Forms.MessageBox]::Show(
        'โปรแกรมระบบผู้ช่วยครูประถมฯ กำลังทำงานอยู่ใน System Tray แล้ว',
        'Vue-School',
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Information
    ) | Out-Null
    exit 0
}

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir 'backend'
$FrontendDir = Join-Path $RootDir 'frontend'
$LogDir = Join-Path $RootDir 'logs'
if (-not (Test-Path $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}

$script:BackendProc = $null
$script:FrontendProc = $null

function Stop-PortListener([int]$Port) {
    $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            & taskkill.exe /PID $c.OwningProcess /T /F | Out-Null
        }
    }
}

function Stop-AppServers {
    if ($script:FrontendProc -and -not $script:FrontendProc.HasExited) {
        & taskkill.exe /PID $script:FrontendProc.Id /T /F | Out-Null
    }
    if ($script:BackendProc -and -not $script:BackendProc.HasExited) {
        & taskkill.exe /PID $script:BackendProc.Id /T /F | Out-Null
    }
    Stop-PortListener 5179
    Stop-PortListener 3333
    $script:FrontendProc = $null
    $script:BackendProc = $null
}

function Start-AppServers {
    Stop-AppServers
    Start-Sleep -Milliseconds 300

    $backendOut = Join-Path $LogDir 'backend.log'
    $backendErr = Join-Path $LogDir 'backend-err.log'
    $frontendOut = Join-Path $LogDir 'frontend.log'
    $frontendErr = Join-Path $LogDir 'frontend-err.log'

    $script:BackendProc = Start-Process -FilePath 'node.exe' `
        -ArgumentList 'src/server.js' `
        -WorkingDirectory $BackendDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $backendOut `
        -RedirectStandardError $backendErr `
        -PassThru

    $script:FrontendProc = Start-Process -FilePath 'node.exe' `
        -ArgumentList 'node_modules/vite/bin/vite.js' `
        -WorkingDirectory $FrontendDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $frontendOut `
        -RedirectStandardError $frontendErr `
        -PassThru
}

function New-SchoolTrayIcon {
    $bmp = New-Object System.Drawing.Bitmap(32, 32)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)

    $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(79, 70, 229))
    $g.FillEllipse($bgBrush, 1, 1, 30, 30)

    $font = New-Object System.Drawing.Font('Segoe UI', 14, [System.Drawing.FontStyle]::Bold)
    $textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $rect = New-Object System.Drawing.RectangleF(0, 0, 32, 32)
    $g.DrawString('S', $font, $textBrush, $rect, $sf)

    $hIcon = $bmp.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($hIcon)
    $g.Dispose()
    return $icon
}

function Open-WebApp {
    Start-Process 'http://localhost:5179'
}

# Build System Tray UI
$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Icon = New-SchoolTrayIcon
$notifyIcon.Text = 'ระบบผู้ช่วยครูประถมฯ (Vue-School)'
$notifyIcon.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip

$itemOpen = $menu.Items.Add('เปิดหน้าเว็บ (http://localhost:5179)')
$itemOpen.Font = New-Object System.Drawing.Font($itemOpen.Font, [System.Drawing.FontStyle]::Bold)
$itemOpen.Add_Click({ Open-WebApp })

$itemStatus = $menu.Items.Add('สถานะ: กำลังทำงาน (Port 3333 / 5179)')
$itemStatus.Enabled = $false

$menu.Items.Add('-') | Out-Null

$itemRestart = $menu.Items.Add('รีสตาร์ทเซิร์ฟเวอร์')
$itemRestart.Add_Click({
    $notifyIcon.ShowBalloonTip(2000, 'Vue-School', 'กำลังรีสตาร์ทเซิร์ฟเวอร์...', [System.Windows.Forms.ToolTipIcon]::Info)
    Start-AppServers
    Start-Sleep -Seconds 2
    $notifyIcon.ShowBalloonTip(2500, 'Vue-School', 'รีสตาร์ทเรียบร้อย พร้อมใช้งานที่ http://localhost:5179', [System.Windows.Forms.ToolTipIcon]::Info)
})

$itemLogs = $menu.Items.Add('เปิดโฟลเดอร์ Log')
$itemLogs.Add_Click({ Start-Process 'explorer.exe' $LogDir })

$menu.Items.Add('-') | Out-Null

$itemExit = $menu.Items.Add('ปิดโปรแกรม (หยุดเซิร์ฟเวอร์)')
$itemExit.Add_Click({
    $notifyIcon.Visible = $false
    Stop-AppServers
    $notifyIcon.Dispose()
    [System.Windows.Forms.Application]::Exit()
})

$notifyIcon.ContextMenuStrip = $menu
$notifyIcon.Add_DoubleClick({ Open-WebApp })
$notifyIcon.Add_BalloonTipClicked({ Open-WebApp })

# Start servers, open browser, and show ready notification
Start-AppServers
Start-Sleep -Seconds 2
Open-WebApp
$notifyIcon.ShowBalloonTip(
    3000,
    'ระบบผู้ช่วยครูประถมฯ พร้อมใช้งาน',
    'ดับเบิลคลิกไอคอนใน System Tray เพื่อเปิดหน้าเว็บ (http://localhost:5179)',
    [System.Windows.Forms.ToolTipIcon]::Info
)

[System.Windows.Forms.Application]::Run()

# Cleanup on exit
Stop-AppServers
if ($mutex) {
    $mutex.ReleaseMutex() | Out-Null
    $mutex.Dispose()
}

