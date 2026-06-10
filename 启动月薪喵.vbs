' ============================================================
'  月薪喵 一键启动（无黑窗版）—— 双击本文件即可召唤猫咪
'  原理：隐藏窗口方式运行 npm start，不会弹出黑色命令行
' ============================================================
Set fso = CreateObject("Scripting.FileSystemObject")
Set ws  = CreateObject("WScript.Shell")

' 切换到脚本所在目录（即项目根目录）
ws.CurrentDirectory = fso.GetParentFolderName(WScript.ScriptFullName)

' 0 = 隐藏窗口，False = 不等待
ws.Run "cmd /c npm start", 0, False
