$files = @("complaints-april-2026", "districts", "offices", "police-stations")
foreach ($file in $files) {
    $csvPath = "$file.csv"
    $jsPath = "$($file -replace '-', '_')_data.js"
    $varName = "$($file.ToUpper() -replace '-', '_')_CSV_DATA"
    
    Write-Host "Bundling $csvPath into $jsPath..."
    
    # Start the JS file
    $backtick = [char]96
    "const $varName = $backtick" | Out-File -FilePath $jsPath -Encoding utf8
    
    # Append the CSV content
    # Note: We need to escape any backticks and dollar signs in the CSV data
    Get-Content $csvPath | ForEach-Object {
        $line = $_ -replace '`', '\`' -replace '\$', '\$'
        $line | Out-File -Append -FilePath $jsPath -Encoding utf8
    }
    
    # Close the JS string
    "$backtick;" | Out-File -Append -FilePath $jsPath -Encoding utf8
}
