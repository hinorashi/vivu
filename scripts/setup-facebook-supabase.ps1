[CmdletBinding()]
param(
  [string]$Repository = 'hinorashi/vivu',
  [string]$ProductionUrl = 'https://hinorashi.github.io/vivu/',
  [ValidateSet('dev', 'prod')]
  [string]$Environment = 'prod'
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$migrationsPath = Join-Path $repoRoot 'supabase\migrations'
$envPath = Join-Path $repoRoot ".env.$Environment"
$schemaName = if ($Environment -eq 'prod') { 'vivu_prod' } else { 'vivu_dev' }
$totalStages = 8

function Show-Stage {
  param([int]$Number, [string]$Title, [string]$Summary)
  Clear-Host
  Write-Host ''
  Write-Host "Vi Vu setup  $Number/$totalStages" -ForegroundColor DarkGray
  Write-Host $Title -ForegroundColor Green
  Write-Host ('=' * 70) -ForegroundColor DarkGreen
  Write-Host ''
  Write-Host $Summary
  Write-Host ''
}

function Pause-Step {
  param([string]$Message = 'Nhấn Enter khi đã hoàn tất bước này')
  Read-Host $Message | Out-Null
}

function Open-Url {
  param([string]$Url)
  Write-Host "Mở: $Url" -ForegroundColor Cyan
  Start-Process $Url
}

function Copy-Text {
  param([string]$Text)
  if (Get-Command Set-Clipboard -ErrorAction SilentlyContinue) {
    Set-Clipboard -Value $Text
    return $true
  }
  return $false
}

function Read-PublicValue {
  param([string]$Prompt, [string]$Fallback = '')
  do {
    $value = Read-Host $Prompt
    if ([string]::IsNullOrWhiteSpace($value)) {
      $value = $Fallback
    }
    $value = $value.Trim()
  } while ([string]::IsNullOrWhiteSpace($value))
  return $value
}

function Set-EnvValue {
  param([string]$Name, [string]$Value)
  $lines = if (Test-Path $envPath) {
    [System.Collections.Generic.List[string]](Get-Content $envPath)
  } else {
    [System.Collections.Generic.List[string]]@()
  }
  $match = -1
  for ($index = 0; $index -lt $lines.Count; $index++) {
    if ($lines[$index] -match "^\s*$([regex]::Escape($Name))=") {
      $match = $index
      break
    }
  }
  $entry = "$Name=$Value"
  if ($match -ge 0) {
    $lines[$match] = $entry
  } else {
    $lines.Add($entry)
  }
  Set-Content -Path $envPath -Value $lines -Encoding utf8
}

function Normalize-RootUrl {
  param([string]$Url)
  $value = $Url.Trim().TrimEnd('/')
  return "$value/"
}

Set-Location $repoRoot
if (-not (Test-Path $migrationsPath)) {
  throw "Không tìm thấy thư mục migration: $migrationsPath"
}

$stageSummary = @'
1. Đăng nhập Supabase.
2. Chọn New project và chọn organization/region phù hợp.
3. Đặt tên project, lưu Database Password ở password manager cá nhân.
4. Chờ Supabase chuyển trạng thái project sang Active.

Database Password không cần đưa cho wizard hoặc ghi vào Vi Vu.
'@
Show-Stage 1 'Tạo Supabase project' $stageSummary
Open-Url 'https://supabase.com/dashboard/projects'
Pause-Step

$stageSummary = @'
Trong Supabase Dashboard:

1. Mở Connect hoặc Project Settings -> API.
2. Copy Project URL, dạng https://<project-ref>.supabase.co.
3. Copy Publishable key, dạng sb_publishable_...

Đây là hai giá trị công khai dành cho browser, được RLS bảo vệ.
'@
Show-Stage 2 'Lấy Project URL và Publishable Key' $stageSummary
$supabaseUrl = Normalize-RootUrl (Read-PublicValue 'Supabase Project URL')
$publishableKey = Read-PublicValue 'Supabase Publishable Key'
$projectRef = ([Uri]$supabaseUrl).Host.Split('.')[0]
if ([string]::IsNullOrWhiteSpace($projectRef)) {
  throw 'Không đọc được project reference từ Supabase URL.'
}
Open-Url "https://supabase.com/dashboard/project/$projectRef/settings/api"
Write-Host ''
Write-Host "Project reference: $projectRef" -ForegroundColor Green
Pause-Step 'Kiểm tra hai giá trị, rồi nhấn Enter'

$stageSummary = @'
Wizard sẽ dùng các migration đã version hóa trong supabase/migrations/.

1. Đăng nhập Supabase CLI nếu được hỏi.
2. Link project theo Project Reference.
3. Push các migration theo thứ tự tăng dần.
4. Xác nhận không có lỗi đỏ.
5. Vào Table Editor và kiểm tra các bảng: profiles, admins, feedback,
   feedback_comments, feedback_events trong schema $schemaName.
'@
Show-Stage 3 'Áp dụng migrations bằng Supabase CLI' $stageSummary
& npm run db:login
if ($LASTEXITCODE -ne 0) {
  throw 'Đăng nhập Supabase CLI không thành công.'
}
& npm run db:link -- --project-ref $projectRef
if ($LASTEXITCODE -ne 0) {
  throw 'Không link được Supabase project.'
}
& npm run db:push
if ($LASTEXITCODE -ne 0) {
  throw 'Không áp dụng được migrations.'
}
Pause-Step

$stageSummary = @'
Mở Authentication -> URL Configuration.

Site URL:
  <production-root>

Redirect URLs:
  <production-root>
  <production-root>admin.html
  <production-root>data-deletion.html
  http://localhost:5173/
  http://localhost:5173/admin.html
  http://localhost:5173/data-deletion.html
  http://127.0.0.1:5173/
  http://127.0.0.1:5173/admin.html
  http://127.0.0.1:5173/data-deletion.html
  http://<LAN-IP>:5173/
  http://<LAN-IP>:5173/admin.html
  http://<LAN-IP>:5173/data-deletion.html

Nếu dùng port hoặc IP LAN khác, thêm đúng các URL theo IP/port đang hiện trong Vite.
Có thể dùng wildcard: http://<LAN-IP>:5173/**
'@
Show-Stage 4 'Cấu hình URL redirect trong Supabase' $stageSummary
$productionRoot = Normalize-RootUrl $ProductionUrl
$productionAdmin = "$($productionRoot.TrimEnd('/'))/admin.html"
$productionDeletion = "$($productionRoot.TrimEnd('/'))/data-deletion.html"
$localRoot = Normalize-RootUrl (Read-PublicValue 'Local Vite URL' 'http://localhost:5173/')
$localAdmin = "$($localRoot.TrimEnd('/'))/admin.html"
$localDeletion = "$($localRoot.TrimEnd('/'))/data-deletion.html"
$loopbackRoot = 'http://127.0.0.1:5173/'
$loopbackAdmin = 'http://127.0.0.1:5173/admin.html'
$loopbackDeletion = 'http://127.0.0.1:5173/data-deletion.html'
$localPort = ([Uri]$localRoot).Port
$lanRoots = @(
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.AddressState -eq 'Preferred'
      -and $_.IPAddress -notlike '127.*'
      -and $_.IPAddress -notlike '169.254.*'
    } |
    ForEach-Object { "http://$($_.IPAddress):$localPort/" }
)
$lanRedirectText = (
  $lanRoots |
    ForEach-Object {
      $_
      "$($_.TrimEnd('/'))/admin.html"
      "$($_.TrimEnd('/'))/data-deletion.html"
    }
) -join "`n  "
$stageText = @"
Site URL: $productionRoot
Redirect URLs:
  $productionRoot
  $productionAdmin
  $productionDeletion
  $localRoot
  $localAdmin
  $localDeletion
  $loopbackRoot
  $loopbackAdmin
  $loopbackDeletion
  $lanRedirectText
"@
Write-Host $stageText -ForegroundColor White
if (Copy-Text $stageText) {
  Write-Host 'Đã copy các URL vào clipboard.' -ForegroundColor Green
}
Open-Url "https://supabase.com/dashboard/project/$projectRef/auth/url-configuration"
Pause-Step

$stageSummary = @'
1. Chọn app type Consumer, không chọn Business.
2. Chọn use case “Authenticate and request data from users with Facebook Login”.
   Không chọn “Facebook Login for Business”, Manage Pages hoặc quản lý tài sản doanh nghiệp.
3. Ở bước Business, chọn “I don't want to connect a business portfolio yet”.
4. Đảm bảo chỉ có public_profile và email. Hai quyền này đủ cho Vi Vu.
5. Vào Settings -> Basic -> App Domains.
   Chỉ thêm hostname có tên miền cấp cao nhất, không có scheme, path hoặc port:
   - <production-domain>
   - <supabase-domain>

   Không dùng localhost hoặc 127.0.0.1 trong App Domains; Meta từ chối cả hai.
6. Vào Facebook Login -> Settings.
7. Nhập đúng một Valid OAuth Redirect URI:
   <supabase-callback>

Không nhập URL GitHub Pages trực tiếp ở đây. Facebook chỉ gọi lại Supabase;
Supabase mới chuyển người dùng về Vi Vu.

Lựa chọn không kết nối portfolio chỉ phù hợp cho tạo app và test. Nếu muốn
người dùng Facebook bên ngoài app roles đăng nhập khi app Live, hãy kiểm tra
Use Cases -> Facebook Login -> Permissions and Features. Meta có thể yêu cầu
Business Verification và App Review trước khi tăng access cho public_profile.
Nếu không muốn xác minh business, dùng Google cho người dùng công chúng.

Nếu bước Use Case không còn cho bỏ Business portfolio, app/use case đã bị chọn sai.
App type và use case không thể đổi sau khi tạo; hãy tạo app Consumer mới.
'@
Show-Stage 5 'Tạo Facebook app' $stageSummary
$facebookCallback = "$($supabaseUrl.TrimEnd('/'))/auth/v1/callback"
$productionDomain = ([Uri]$productionRoot).Host
$supabaseDomain = ([Uri]$supabaseUrl).Host
Write-Host "Supabase callback: $facebookCallback" -ForegroundColor White
if (Copy-Text $facebookCallback) {
  Write-Host 'Đã copy callback vào clipboard để dán vào Facebook Login Settings.' -ForegroundColor Green
}
Open-Url 'https://developers.facebook.com/apps/creation/'
Pause-Step 'Tạo app và cấu hình Facebook Login, rồi nhấn Enter'
$facebookAppId = Read-PublicValue 'Facebook App ID (chỉ giữ tạm trong wizard)'
Open-Url "https://developers.facebook.com/apps/$facebookAppId/settings/basic/"
Write-Host ''
Write-Host 'Ở Settings -> Basic:' -ForegroundColor White
Write-Host "  - App Domains: $productionDomain, $supabaseDomain"
Write-Host '  - App Domains không có scheme, path hoặc port; không dùng localhost/127.0.0.1.'
Write-Host "  - App ID trên trang phải khớp $facebookAppId trong URL OAuth/Supabase."
Write-Host '  - điền Privacy Policy/User Data Deletion/Terms nếu Facebook yêu cầu.'
Write-Host '  - giữ App Secret bí mật; chưa dán vào terminal.'
Write-Host ''
Pause-Step 'Mở được Basic Settings, rồi nhấn Enter'
Write-Host ''
Write-Host 'Điền các trường bắt buộc của Facebook Basic Settings:' -ForegroundColor White
Write-Host "  - App icon 1024 x 1024: $repoRoot\assets\app-icon-1024.png"
Write-Host "  - Privacy Policy URL: $($ProductionUrl.TrimEnd('/'))/privacy.html"
Write-Host "  - User Data Deletion URL: $($ProductionUrl.TrimEnd('/'))/data-deletion.html"
Write-Host "  - Terms of Service URL: $($ProductionUrl.TrimEnd('/'))/terms.html"
Write-Host '  - Category: Education (hoặc Travel and Local nếu menu đó có sẵn)'
Write-Host ''
Pause-Step 'Sau khi điền đủ 4 trường, nhấn Enter'

$stageSummary = @'
Trong Supabase Authentication -> Providers -> Facebook:

1. Bật Facebook Enabled.
2. Nhập Facebook Client ID = App ID.
3. Vào Facebook Settings -> Basic -> Show App Secret.
4. Dán App Secret trực tiếp vào Facebook Client Secret trên Supabase.
5. Bấm Save trong Supabase.

Wizard cố ý không đọc hoặc lưu App Secret.
'@
Show-Stage 6 'Bật Facebook provider trong Supabase' $stageSummary
Write-Host "Facebook App ID: $facebookAppId" -ForegroundColor White
Write-Host "Callback URL: $facebookCallback" -ForegroundColor White
Open-Url "https://supabase.com/dashboard/project/$projectRef/auth/providers"
Pause-Step

$stageSummary = @'
Wizard sẽ:

- Ghi cấu hình công khai vào .env.$Environment
- Chọn profile $Environment và schema $schemaName
- Nếu đây là profile prod và gh CLI đã đăng nhập, ghi hai GitHub Actions Variables

Không có secret Facebook hay service_role key trong bước này.
'@
Show-Stage 7 'Ghi cấu hình công khai vào repo và GitHub' $stageSummary
Set-EnvValue 'VITE_SUPABASE_PROFILE' $Environment
Set-EnvValue 'VITE_SUPABASE_URL' $supabaseUrl.TrimEnd('/')
Set-EnvValue 'VITE_SUPABASE_PUBLISHABLE_KEY' $publishableKey
Set-EnvValue 'VITE_SUPABASE_SCHEMA' $schemaName
Write-Host "Đã cập nhật: $envPath" -ForegroundColor Green

$gh = Get-Command gh -ErrorAction SilentlyContinue
if ($Environment -eq 'prod' -and $gh) {
  & gh auth status *> $null
  if ($LASTEXITCODE -eq 0) {
    & gh variable set VITE_SUPABASE_URL --body $supabaseUrl.TrimEnd('/') --repo $Repository
    if ($LASTEXITCODE -ne 0) { throw 'Không ghi được GitHub variable VITE_SUPABASE_URL.' }
    & gh variable set VITE_SUPABASE_PUBLISHABLE_KEY --body $publishableKey --repo $Repository
    if ($LASTEXITCODE -ne 0) { throw 'Không ghi được GitHub variable VITE_SUPABASE_PUBLISHABLE_KEY.' }
    Write-Host "Đã ghi hai Actions Variables cho $Repository." -ForegroundColor Green
  } else {
    Write-Host 'gh chưa đăng nhập. Chạy `gh auth login`, rồi thêm hai Variables thủ công hoặc chạy lại wizard.' -ForegroundColor Yellow
    Open-Url "https://github.com/$Repository/settings/variables/actions"
  }
} elseif ($Environment -eq 'prod') {
  Write-Host 'Không tìm thấy gh CLI. Mở trang Variables để thêm hai giá trị thủ công.' -ForegroundColor Yellow
  Open-Url "https://github.com/$Repository/settings/variables/actions"
} else {
  Write-Host 'Profile dev không ghi GitHub Actions Variables của production.' -ForegroundColor Yellow
}
Pause-Step

$stageSummary = @'
1. Mở trang Vi Vu local và đăng nhập Google/Facebook một lần để tạo user.
2. Mở admin.html; trang sẽ hiện email và UUID nếu chưa có quyền.
3. Đặt SUPABASE_URL và SUPABASE_SECRET_KEY chỉ trong terminal local hiện tại.
4. Chạy: npm run admin:grant:$Environment -- --email "<email vừa hiện>"
5. Tải lại admin.html và kiểm tra quyền.
6. Gửi một góp ý trên bản đồ, duyệt trong admin, xác nhận pin/thread xuất hiện.
'@
Show-Stage 8 'Cấp admin và kiểm thử toàn luồng' $stageSummary
Write-Host 'Wizard có thể mở Vite trong một PowerShell mới.' -ForegroundColor White
$startServer = Read-Host 'Mở `npm run dev` trong cửa sổ mới? [Y/n]'
if ([string]::IsNullOrWhiteSpace($startServer) -or $startServer -match '^(?i:y|yes)$') {
  $quotedRoot = $repoRoot.Replace("'", "''")
  Start-Process powershell.exe -ArgumentList @(
    '-NoExit',
    '-Command',
    "Set-Location '$quotedRoot'; npm run dev"
  )
}
Open-Url $localRoot
Pause-Step 'Đăng nhập Google/Facebook ít nhất một lần, rồi nhấn Enter'
Open-Url "https://supabase.com/dashboard/project/$projectRef/auth/users"
$adminEmail = Read-PublicValue 'Email của tài khoản quản trị'
Write-Host ''
Write-Host 'Trong terminal local khác, chạy:' -ForegroundColor White
Write-Host "  `$env:SUPABASE_URL=`"$($supabaseUrl.TrimEnd('/'))`""
Write-Host '  $env:SUPABASE_SECRET_KEY="<secret key local>"'
Write-Host "  npm run admin:grant:$Environment -- --email '$adminEmail'"
Write-Host ''
Write-Host "Không đưa SUPABASE_SECRET_KEY vào .env.$Environment, GitHub Variables hoặc repo." -ForegroundColor Yellow
Pause-Step 'Đã chạy lệnh cấp quyền, rồi nhấn Enter'
Open-Url $localAdmin
Write-Host ''
Write-Host 'Hoàn tất checklist:' -ForegroundColor Green
Write-Host '  [ ] Facebook đăng nhập và quay về đúng trang Vi Vu.'
Write-Host "  [ ] User có profile trong bảng $schemaName.profiles."
Write-Host '  [ ] User admin mở được admin.html.'
Write-Host '  [ ] Góp ý mới nằm ở trạng thái pending.'
Write-Host '  [ ] Sau khi duyệt, pin hiện trên bản đồ trong tab khác.'
Write-Host '  [ ] Bình luận mới cũng vào hàng chờ duyệt.'
Write-Host ''
Write-Host 'Cấu hình hoàn tất. Có thể đóng wizard.' -ForegroundColor Green
Write-Host 'Lưu ý: không đưa service_role key/App Secret vào GitHub hay source code.' -ForegroundColor Yellow
