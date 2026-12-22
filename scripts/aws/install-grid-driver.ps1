<powershell>
# 8/24 Elite Cloud VM Lab: EC2 user data for Windows GPU workstations (G4dn, G5, G6).
# Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
#
# Downloads the NVIDIA GRID driver that AWS provides free to its customers, installs it
# silently and restarts once. The instance role needs read access to the
# ec2-windows-nvidia-drivers bucket (deploy.sh adds it). If the silent install fails,
# the installer stays in C:\NVIDIA so you can run it by hand.
$ErrorActionPreference = 'Stop'
$Dir = 'C:\NVIDIA'
New-Item -ItemType Directory -Path $Dir -Force | Out-Null
Start-Transcript -Path (Join-Path $Dir 'install.log') -Append
try {
    $Bucket = 'ec2-windows-nvidia-drivers'
    $Objects = Get-S3Object -BucketName $Bucket -KeyPrefix 'latest' -Region us-east-1
    foreach ($Object in $Objects) {
        if ($Object.Size -gt 0) {
            $Local = Join-Path $Dir ([IO.Path]::GetFileName($Object.Key))
            Copy-S3Object -BucketName $Bucket -Key $Object.Key -LocalFile $Local -Region us-east-1 | Out-Null
        }
    }
    $Installer = Get-ChildItem -Path $Dir -Filter '*.exe' | Sort-Object Length -Descending | Select-Object -First 1
    if (-not $Installer) { throw 'No driver installer was downloaded.' }
    Write-Output "Installing $($Installer.Name)"
    $Process = Start-Process -FilePath $Installer.FullName -ArgumentList '-s', '-noreboot' -Wait -PassThru
    Write-Output "Installer exit code: $($Process.ExitCode)"
    # Hide the licensing page: GRID on EC2 is licensed through AWS.
    New-Item -Path 'HKLM:\SOFTWARE\NVIDIA Corporation\Global\GridLicensing' -Force | Out-Null
    New-ItemProperty -Path 'HKLM:\SOFTWARE\NVIDIA Corporation\Global\GridLicensing' -Name 'NvCplDisableManageLicensePage' -PropertyType DWord -Value 1 -Force | Out-Null
    Stop-Transcript
    Restart-Computer -Force
}
catch {
    Write-Output "Driver install did not finish: $_"
    Set-Content -Path (Join-Path $Dir 'README.txt') -Value 'The automatic NVIDIA GRID install did not finish. Run the .exe in this folder, then restart Windows. See install.log.'
    Stop-Transcript
}
</powershell>
