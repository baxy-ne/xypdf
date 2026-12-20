# Converts one Office document to PDF with the installed Microsoft Office application
# (crates/create/src/office_ms.rs). Run by Windows PowerShell 5.1 in a private work folder.
#
# Exit codes: 0 converted, 2 the application can't be started, 3 the document can't be opened
# (damaged, password-protected or not this application's format), 4 the export failed.
#
# Safety: macros are force-disabled before anything opens, the document opens read-only without
# updating links or prompting, a password-protected document fails instead of asking (a password
# that can't be right is passed), and nothing is added to the recent files. An application
# instance that was already running (PowerPoint only runs once) is left running.

param(
    [Parameter(Mandatory = $true)][ValidateSet('Word', 'Excel', 'PowerPoint')][string]$App,
    [Parameter(Mandatory = $true)][string]$In,
    [Parameter(Mandatory = $true)][string]$Out,
    [Parameter(Mandatory = $true)][string]$PidFile
)

$ErrorActionPreference = 'Stop'
$progId = @{ Word = 'Word.Application'; Excel = 'Excel.Application'; PowerPoint = 'PowerPoint.Application' }[$App]
$process = @{ Word = 'WINWORD'; Excel = 'EXCEL'; PowerPoint = 'POWERPNT' }[$App]
$noPassword = 'xypdf-' + [Guid]::NewGuid().ToString('N')
$missing = [Type]::Missing

$before = @(Get-Process -Name $process -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
try {
    $office = New-Object -ComObject $progId
} catch {
    exit 2
}
# The processes this run started: the caller stops exactly these if the run takes too long.
$started = @(Get-Process -Name $process -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id } | ForEach-Object { $_.Id })
Set-Content -LiteralPath $PidFile -Value ($started -join ',') -Encoding Ascii

$code = 0
$document = $null
try {
    $office.AutomationSecurity = 3 # msoAutomationSecurityForceDisable
    switch ($App) {
        'Word' {
            $office.Visible = $false
            $office.DisplayAlerts = 0 # wdAlertsNone
            try {
                # FileName, ConfirmConversions, ReadOnly, AddToRecentFiles, PasswordDocument,
                # PasswordTemplate, Revert, WritePasswordDocument, WritePasswordTemplate, Format,
                # Encoding, Visible, OpenAndRepair, DocumentDirection, NoEncodingDialog
                $document = $office.Documents.Open($In, $false, $true, $false, $noPassword, $noPassword, $false, $noPassword, $noPassword, 0, $missing, $false, $false, $missing, $true)
            } catch { $code = 3; break }
            try { $document.ExportAsFixedFormat($Out, 17) } catch { $code = 4 } # wdExportFormatPDF
        }
        'Excel' {
            $office.Visible = $false
            $office.DisplayAlerts = $false
            $office.AskToUpdateLinks = $false
            try {
                # FileName, UpdateLinks, ReadOnly, Format, Password, WriteResPassword,
                # IgnoreReadOnlyRecommended, Origin, Delimiter, Editable, Notify, Converter, AddToMru
                $document = $office.Workbooks.Open($In, 0, $true, $missing, $noPassword, $noPassword, $true, $missing, $missing, $false, $false, $missing, $false)
            } catch { $code = 3; break }
            try { $document.ExportAsFixedFormat(0, $Out) } catch { $code = 4 } # xlTypePDF
        }
        'PowerPoint' {
            $office.DisplayAlerts = 1 # ppAlertsNone
            try {
                # "file::password::" opens a protected presentation with that password or fails.
                # ReadOnly msoTrue, Untitled msoFalse, WithWindow msoFalse.
                $document = $office.Presentations.Open("${In}::${noPassword}::", -1, 0, 0)
            } catch { $code = 3; break }
            try { $document.SaveAs($Out, 32) } catch { $code = 4 } # ppSaveAsPDF
        }
    }
} catch {
    if ($code -eq 0) { $code = 4 }
} finally {
    if ($null -ne $document) {
        try {
            switch ($App) {
                'Word' { $document.Close(0) } # wdDoNotSaveChanges
                'Excel' { $document.Close($false) }
                'PowerPoint' { $document.Close() }
            }
        } catch {}
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($document)
    }
    # Quit only an instance this run started.
    if ($started.Count -gt 0) {
        try { $office.Quit() } catch {}
    }
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($office)
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
exit $code
