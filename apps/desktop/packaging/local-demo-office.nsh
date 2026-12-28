!macro customInstall
  WriteRegStr SHCTX "Software\Classes\creativeworkos-demo" "" "URL:Creative Work OS Office Invitation"
  WriteRegStr SHCTX "Software\Classes\creativeworkos-demo" "URL Protocol" ""
  WriteRegStr SHCTX "Software\Classes\creativeworkos-demo\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
!macroend

!macro customUnInstall
  ReadRegStr $0 SHCTX "Software\Classes\creativeworkos-demo\shell\open\command" ""
  StrCmp $0 '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"' 0 +2
  DeleteRegKey SHCTX "Software\Classes\creativeworkos-demo"
!macroend
