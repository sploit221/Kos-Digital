Add-Type -AssemblyName System.Drawing
$areas = @(
  @{n=1; slug='teras-depan'; label='Teras Depan'; c1=[System.Drawing.Color]::FromArgb(255,16,185,129); c2=[System.Drawing.Color]::FromArgb(255,6,95,70)},
  @{n=2; slug='area-depan'; label='Area Depan'; c1=[System.Drawing.Color]::FromArgb(255,52,211,153); c2=[System.Drawing.Color]::FromArgb(255,15,118,110)},
  @{n=3; slug='kamar-tidur'; label='Kamar Tidur'; c1=[System.Drawing.Color]::FromArgb(255,5,150,105); c2=[System.Drawing.Color]::FromArgb(255,30,41,59)},
  @{n=4; slug='kamar-mandi'; label='Kamar Mandi'; c1=[System.Drawing.Color]::FromArgb(255,45,212,191); c2=[System.Drawing.Color]::FromArgb(255,15,23,42)},
  @{n=5; slug='dapur'; label='Dapur'; c1=[System.Drawing.Color]::FromArgb(255,16,185,129); c2=[System.Drawing.Color]::FromArgb(255,17,24,39)},
  @{n=6; slug='area-belakang'; label='Area Belakang'; c1=[System.Drawing.Color]::FromArgb(255,74,222,128); c2=[System.Drawing.Color]::FromArgb(255,20,83,45)}
)
$outDir = 'public/images/tour'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
foreach ($a in $areas) {
  $w=2048; $h=1024
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $rect = New-Object System.Drawing.Rectangle 0,0,$w,$h
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, $a.c1, $a.c2, 45
  $g.FillRectangle($brush, $rect)
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(35,255,255,255)), 2
  for ($x=0; $x -lt $w; $x+=128) { $g.DrawLine($pen, $x, 0, $x, $h) }
  for ($y=0; $y -lt $h; $y+=128) { $g.DrawLine($pen, 0, $y, $w, $y) }
  $fontBig = New-Object System.Drawing.Font 'Arial', 72, ([System.Drawing.FontStyle]::Bold)
  $fontSmall = New-Object System.Drawing.Font 'Arial', 32, ([System.Drawing.FontStyle]::Regular)
  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,255,255,255))
  $white2 = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(210,255,255,255))
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = 'Center'
  $sf.LineAlignment = 'Center'
  $g.DrawString('TUR VIRTUAL 360', $fontSmall, $white2, [System.Drawing.RectangleF]::new(0, 360, $w, 60), $sf)
  $g.DrawString($a.label, $fontBig, $white, [System.Drawing.RectangleF]::new(0, 430, $w, 120), $sf)
  $g.DrawString('Kos Digital - Batam Center', $fontSmall, $white2, [System.Drawing.RectangleF]::new(0, 560, $w, 60), $sf)
  $path = Join-Path $outDir ("scene-{0}-{1}.jpg" -f $a.n, $a.slug)
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Jpeg)
  $g.Dispose(); $brush.Dispose(); $pen.Dispose(); $white.Dispose(); $white2.Dispose(); $bmp.Dispose()
  Write-Output "created $path"
}
