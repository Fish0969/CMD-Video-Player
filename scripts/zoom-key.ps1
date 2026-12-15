# Presses Ctrl + 0, the "normal size" key of Windows Terminal, each time a line arrives.
# src/zoom.js starts this in the background, and it ends together with the player.
param([string]$Title = 'CMD Video Player', [switch]$Test)

Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class Front {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);
}
'@

while ($null -ne [Console]::In.ReadLine()) {
    # The key goes to the window in front, so make sure that this is the player.
    $window = [Front]::GetForegroundWindow()
    $text = New-Object Text.StringBuilder 512
    [void][Front]::GetWindowText($window, $text, 512)
    $id = [uint32]0
    [void][Front]::GetWindowThreadProcessId($window, [ref]$id)
    $name = (Get-Process -Id $id -ErrorAction SilentlyContinue).ProcessName
    $isPlayer = $name -eq 'WindowsTerminal' -and $text.ToString().Contains($Title)
    if ($Test) { "pressed: $isPlayer" }
    elseif ($isPlayer) { [Windows.Forms.SendKeys]::SendWait('^0') }
}
