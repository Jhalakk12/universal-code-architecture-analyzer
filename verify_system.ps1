Clear-Host

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "         POLYCODE UNIVERSAL ARCHITECTURE - SYSTEM HEALTH CHECK        " -ForegroundColor Cyan
Write-Host "                    B.Tech Major Project PRJ4904                      " -ForegroundColor DarkCyan
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""

$services = @(
  @{ Name = "Module 1: Language Parser (Tree-sitter gRPC)"; Port = 50051; Desc = "AST Parser for C, Go, Java, Py, Rb, Rs" },
  @{ Name = "Module 2/3: Rust Graph Engine & API Server"; Port = 3000;  Desc = "Rayon Graph Builder & Axum HTTP" },
  @{ Name = "Module 4: GraphRAG Intelligence Engine";        Port = 8080;  Desc = "NetworkX Topology & Groq LLM" },
  @{ Name = "Tier 4: React Cytoscape Visual Canvas";        Port = 5173;  Desc = "Reactive UI, HUD & Blast Radius" }
)

$allPassed = $true

foreach ($s in $services) {
  $conn = Get-NetTCPConnection -LocalPort $s.Port -State Listen -ErrorAction SilentlyContinue
  if ($conn) {
    Write-Host (" [PASS] " + $s.Name.PadRight(46) + " [Port :" + $s.Port + "] - ONLINE") -ForegroundColor Green
    Write-Host ("        " + $s.Desc) -ForegroundColor DarkGray
  } else {
    Write-Host (" [FAIL] " + $s.Name.PadRight(46) + " [Port :" + $s.Port + "] - OFFLINE") -ForegroundColor Red
    $allPassed = $false
  }
}

Write-Host ""
Write-Host "----------------------------------------------------------------------" -ForegroundColor Cyan

if ($allPassed) {
  Write-Host " STATUS: ALL 4 MICROSERVICES ARE ACTIVE & OPERATIONAL!" -ForegroundColor Green
  Write-Host " SYSTEM IS 100% READY FOR YOUR LIVE PROJECT DEMONSTRATION & DEFENSE." -ForegroundColor Cyan
} else {
  Write-Host " WARNING: Some services are offline. Run start.bat to launch all 4." -ForegroundColor Yellow
}

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""
