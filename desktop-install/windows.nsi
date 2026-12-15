Unicode true
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
AllowSkipFiles off
Name "${APPNAME}"
OutFile "${OUTPUT}"
!define DEST "$LOCALAPPDATA\Programs\need-for-sandur"
!define GAME "need-for-sandur.exe"
!define LINK "$SMPROGRAMS\Need For Speed - Ingjaldssandur.lnk"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\is.ingjaldssandur.need-for-sandur"
InstallDir "${DEST}"

!include "MUI2.nsh"
!include "x64.nsh"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_LANGDLL_WINDOWTITLE "Ingjaldssandur"
!define MUI_LANGDLL_INFO "Veldu tungumál / Choose a language"
!define MUI_WELCOMEPAGE_TITLE "${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "$(Welcome)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "$(Ready)"
!define MUI_FINISHPAGE_TEXT "$(FindGame)"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${GAME}"
!define MUI_FINISHPAGE_RUN_TEXT "$(Play)"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Icelandic"
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_RESERVEFILE_LANGDLL

LangString Welcome ${LANG_ICELANDIC} "Lokaðu leiknum ef hann er opinn.$\r$\n$\r$\nVeldu Setja upp til að setja leikinn upp eða uppfæra hann fyrir þig. Vistaður árangur og stillingar haldast óbreytt."
LangString Welcome ${LANG_ENGLISH} "Close the game if it is open.$\r$\n$\r$\nChoose Install to install or update the game for your account. Your saved progress and settings stay in place."
LangString Ready ${LANG_ICELANDIC} "Leikurinn er tilbúinn"
LangString Ready ${LANG_ENGLISH} "Ready to play"
LangString FindGame ${LANG_ICELANDIC} "Þú getur líka opnað leikinn úr Start-valmyndinni. Leitaðu að Ingjaldssandur."
LangString FindGame ${LANG_ENGLISH} "You can also find the game in the Start menu. Search for Ingjaldssandur."
LangString Play ${LANG_ICELANDIC} "Opna leikinn"
LangString Play ${LANG_ENGLISH} "Play now"
LangString Need64 ${LANG_ICELANDIC} "Leikurinn þarf 64 bita útgáfu af Windows."
LangString Need64 ${LANG_ENGLISH} "The game requires 64-bit Windows."
LangString InUse ${LANG_ICELANDIC} "Lokaðu leiknum og reyndu aftur."
LangString InUse ${LANG_ENGLISH} "Close the game and try again."
LangString Occupied ${LANG_ICELANDIC} "Önnur skrá eða mappa er í vegi fyrir uppsetningu. Engu var breytt.$\r$\n$INSTDIR"
LangString Occupied ${LANG_ENGLISH} "An existing file or folder prevents installation. Nothing was changed.$\r$\n$INSTDIR"
LangString Failed ${LANG_ICELANDIC} "Uppsetningin tókst ekki. Lokaðu leiknum og reyndu aftur."
LangString Failed ${LANG_ENGLISH} "Setup could not finish. Close the game and try again."

Function .onInit
  SetShellVarContext current
  StrCpy $INSTDIR "${DEST}"
  StrCpy $LANGUAGE ${LANG_ICELANDIC}
  !insertmacro MUI_LANGDLL_DISPLAY
  ${Unless} ${RunningX64}
    MessageBox MB_ICONSTOP|MB_OK "$(Need64)" /SD IDOK
    Abort
  ${EndUnless}
FunctionEnd

Function un.onInit
  SetShellVarContext current
  StrCpy $INSTDIR "${DEST}"
  ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
  StrCmp $0 "$INSTDIR" +2
    Abort
  ReadRegStr $LANGUAGE HKCU "${KEY}" "Language"
FunctionEnd

; Check for a locked executable before changing any installed files.
!macro CheckClosed
  ${If} ${FileExists} "$INSTDIR\${GAME}"
    ClearErrors
    FileOpen $0 "$INSTDIR\${GAME}" a
    ${If} ${Errors}
      MessageBox MB_ICONSTOP|MB_OK "$(InUse)" /SD IDOK
      Abort
    ${EndIf}
    FileClose $0
  ${EndIf}
!macroend

; RemovePayloadFiles and RemovePayloadDirs list exactly this build's files and folders.
!include "${REMOVE}"

Section "Install"
  ReadRegStr $R0 HKCU "${KEY}" "InstallLocation"
  ${If} $R0 != "$INSTDIR"
    ${If} ${FileExists} "$INSTDIR\*.*"
    ${OrIf} ${FileExists} "${LINK}"
      MessageBox MB_ICONSTOP|MB_OK "$(Occupied)" /SD IDOK
      Abort
    ${EndIf}
  ${EndIf}
  !insertmacro CheckClosed
  ; An update first runs the previous uninstaller in place, only from the folder
  ; this game owns and never from a registry command. It deletes exactly the files
  ; that version listed, so none go stale. Stop if it fails or cannot start.
  ${If} $R0 == "$INSTDIR"
  ${AndIf} ${FileExists} "$INSTDIR\uninstall.exe"
    ClearErrors
    ExecWait '"$INSTDIR\uninstall.exe" /S _?=$INSTDIR' $1
    ${If} ${Errors}
    ${OrIf} $1 != "0"
    ${OrIf} ${FileExists} "$INSTDIR\${GAME}"
      Goto failed
    ${EndIf}
  ${EndIf}
  ClearErrors
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  SetOutPath "$INSTDIR"
  IfErrors failed
  File /r "${PAYLOAD}\*"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortcut "${LINK}" "$INSTDIR\${GAME}"
  WriteRegStr HKCU "${KEY}" "Language" "$LANGUAGE"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${GAME}"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  IfErrors failed done
  failed:
    MessageBox MB_ICONSTOP|MB_OK "$(Failed)" /SD IDOK
    Abort
  done:
SectionEnd

Section "Uninstall"
  !insertmacro CheckClosed
  Delete "${LINK}"
  ; A listed file that cannot be deleted fails the uninstall before any folder
  ; or registry change, so setup and a later retry still find the install.
  ClearErrors
  !insertmacro RemovePayloadFiles
  ${If} ${Errors}
    MessageBox MB_ICONSTOP|MB_OK "$(InUse)" /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  !insertmacro RemovePayloadDirs
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  ; Files the game did not install keep the folder. Keep only its owner record,
  ; hidden from Apps, so a reinstall can use the folder and leave those files.
  ${If} ${FileExists} "$INSTDIR\*.*"
    WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  ${EndIf}
SectionEnd
