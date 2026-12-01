param(
    [Parameter(Mandatory)][string]$Source,
    [Parameter(Mandatory)][string]$Output,
    [double]$Scale = 0.40,
    [string]$LayoutFile
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
if ($LayoutFile) {
    $poses = @(Get-Content -Raw -LiteralPath $LayoutFile | ConvertFrom-Json)
} else {
    # Source coordinates for the included 1536 × 1024 illustrations.
    $poses = @(
        @{ x=0; y=0; w=507; h=512; anchor=247 },
        @{ x=507; y=0; w=552; h=512; anchor=780 },
        @{ x=1059; y=0; w=477; h=512; anchor=1270 },
        @{ x=0; y=512; w=487; h=512; anchor=235 },
        @{ x=487; y=512; w=580; h=512; anchor=777 },
        @{ x=1067; y=512; w=469; h=512; anchor=1280 }
    )
}
if ($poses.Count -ne 6) { throw 'Expected six pose rectangles in reading order.' }

$sheet = [System.Drawing.Bitmap]::new((Resolve-Path -LiteralPath $Source).Path)
$atlas = [System.Drawing.Bitmap]::new(672, 432, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($atlas)
try {
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
    $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
    for ($i = 0; $i -lt $poses.Count; $i++) {
        $p = $poses[$i]
        if ($p.x -lt 0 -or $p.y -lt 0 -or $p.w -le 0 -or $p.h -le 0 -or
            $p.x + $p.w -gt $sheet.Width -or $p.y + $p.h -gt $sheet.Height) {
            throw "Pose $i is outside the source image."
        }
        $left = $p.x + $p.w
        $top = $p.y + $p.h
        $right = -1
        $bottom = -1
        for ($y = $p.y; $y -lt $p.y + $p.h; $y++) {
            for ($x = $p.x; $x -lt $p.x + $p.w; $x++) {
                if ($sheet.GetPixel($x, $y).A -ge 96) {
                    $left = [Math]::Min($left, $x)
                    $top = [Math]::Min($top, $y)
                    $right = [Math]::Max($right, $x)
                    $bottom = [Math]::Max($bottom, $y)
                }
            }
        }
        if ($bottom -lt 0) { throw "Pose $i contains no visible pixels." }
        if ($left -eq $p.x -or $top -eq $p.y -or $right -eq ($p.x + $p.w - 1) -or $bottom -eq ($p.y + $p.h - 1)) {
            throw "Pose $i touches its source rectangle edge. Adjust the layout or the source sheet."
        }
        $w = [int](($right - $left + 1) * $Scale)
        $h = [int](($bottom - $top + 1) * $Scale)
        $dx = 112 + [int](($left - $p.anchor) * $Scale)
        $dy = 198 - $h
        if ($dx -lt 0 -or $dy -lt 0 -or $dx + $w -gt 224 -or $dy + $h -gt 216) {
            throw "Pose $i does not fit its atlas cell. Adjust the anchor or scale."
        }
        $column = $i % 3
        $row = [int][Math]::Floor($i / 3)
        $target = [System.Drawing.Rectangle]::new($column * 224 + $dx, $row * 216 + $dy, $w, $h)
        $graphics.DrawImage($sheet, $target, $left, $top, $right - $left + 1, $bottom - $top + 1, 'Pixel')
    }
    $atlas.Save($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output), 'Png')
} finally {
    $graphics.Dispose()
    $atlas.Dispose()
    $sheet.Dispose()
}
