# Always query ACE afresh. Monitor mode publishes status only, never rates.
param([switch]$Monitor)
$ErrorActionPreference = 'Stop'
$base = 'https://trade.cbp.dhs.gov/ace/adcvd/service-messages/messages/public/'
$query = '{"filter":"","sortDirection":"asc","pageIndex":0,"pageSize":500,"sortActive":"imn","maxResultSize":1,"pageOrSortRequest":false}'
$pins = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'cbp-pins.json') -Raw | ConvertFrom-Json -AsHashtable
$cache = Join-Path $PSScriptRoot ('../.tools/cbp-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $cache -Force | Out-Null
Write-Output "Snapshots: $cache"

function Read-PublicInstruction([string]$Endpoint, [switch]$Search) {
    $options = @{ Uri = $base + $Endpoint; TimeoutSec = 20; MaximumRetryCount = 1; RetryIntervalSec = 2 }
    Start-Sleep -Milliseconds 300
    if ($Search) {
        return Invoke-RestMethod @options -Method Post -ContentType 'application/json' -Body $query
    }
    return Invoke-RestMethod @options
}

New-Item -ItemType File -Path (Join-Path $cache "started") | Out-Null
$clock = [System.Diagnostics.Stopwatch]::StartNew()
foreach ($docket in $pins.Keys) {
    if ($Monitor -and $clock.Elapsed.TotalMinutes -ge 12) { break }
    $pin = $pins[$docket]
    $id = $docket.Replace('-', '')
    if ($id -cnotmatch '^[AC]570\d{3}$' -or $pin.imn -notmatch '^\d+$' -or $pin.message -notmatch '^\d{7}$') {
        throw "Invalid pin for $docket"
    }
    try {
        $search = Read-PublicInstruction "quickSearchMessage-ServerSide/$id" -Search
        $search | ConvertTo-Json -Depth 9 -Compress | Set-Content -LiteralPath (Join-Path $cache "$docket.json") -Encoding utf8
        $matchesForCase = @($search.resultData | Where-Object {
            $_.publicIndicator -eq 'Y' -and $_.status -eq 'Active' -and ($_.caseNumber -split ';\s*') -contains $id -and
            $_.messageNumber -eq $pin.message -and $_.imn -eq $pin.imn
        })
        if ($matchesForCase.Count -ne 1 -or $search.returningLimitedResults -or $search.resultData.Count -ne $search.totalRecords) {
            throw "$docket incomplete search or inactive instruction"
        }
        $header = Read-PublicInstruction "getMessageHeaderDetails/$($pin.imn)"
        if ($header.accessType -eq 'Public' -and $header.messageNumber -eq $pin.message -and
            ($header.inactiveDate -or $header.statusDesc -eq 'Inactive')) {
            @{header=($header | Select-Object inactiveDate,statusDesc); text=''} | ConvertTo-Json |
                Set-Content -LiteralPath (Join-Path $cache "m$($pin.message).json") -Encoding utf8
            throw "$docket inactive header"
        }
        if ($header.accessType -ne 'Public' -or $header.statusDesc -ne 'Active' -or
            $header.messageNumber -ne $pin.message -or $header.caseNumberList -notcontains $id) {
            throw "$docket invalid public header"
        }
        $body = Read-PublicInstruction "getMsgBody/$($pin.imn)"
        if (!$body.text) { throw "$docket missing body" }
        $fields = 'accessType','caseNumberList','category','correctionMessage','effectiveDate','frCite','frDate','imn',
                  'inactiveDate','messageDate','messageNumber','statusCode','statusDesc','type'
        @{header=($header | Select-Object -Property $fields); text=$body.text} | ConvertTo-Json -Depth 8 |
            Set-Content -LiteralPath (Join-Path $cache "m$($pin.message).json") -Encoding utf8
        # The same public scope decision covers both aluminum orders. Verify
        # its full text once and its listing independently for each docket.
        if ($pin.scopeRuling) {
            $rule = $pin.scopeRuling
            if ($rule.imn -notmatch '^\d+$' -or $rule.message -notmatch '^\d{7}$') { throw "Invalid scope reference" }
            $target = Join-Path $cache "m$($rule.message).json"
            if (!(Test-Path -LiteralPath $target)) {
                $scopeHeader = Read-PublicInstruction "getMessageHeaderDetails/$($rule.imn)"
                if ($scopeHeader.accessType -ne 'Public' -or $scopeHeader.messageNumber -ne $rule.message) {
                    throw "Scope message not publicly verifiable"
                }
                $scopeText = ''
                if ($scopeHeader.statusDesc -eq 'Active' -and !$scopeHeader.inactiveDate) {
                    $scopeText = (Read-PublicInstruction "getMsgBody/$($rule.imn)").text
                    if (!$scopeText) { throw "Missing scope ruling" }
                }
                @{header=($scopeHeader | Select-Object -Property ($fields + 'subtype')); text=$scopeText} |
                    ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $target -Encoding utf8
            }
        }
        Write-Output "$docket $($pin.message)"
    } catch {
        if (!$Monitor) { throw }
        Write-Warning "$docket public ACE verification incomplete"
    }
}
if ($Monitor) {
    python (Join-Path $PSScriptRoot 'monitor-cbp.py') $cache
} else {
    python (Join-Path $PSScriptRoot 'review-cbp.py') $cache --fetch-notices
}
if ($LASTEXITCODE -ne 0) { throw "CBP verification did not finish" }
