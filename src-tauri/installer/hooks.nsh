; Installer hooks of the Beatra setup (NSIS), included by Tauri's installer.nsi
; through bundle > windows > nsis > installerHooks.
;
; Adds a "Beatra Repair" Start Menu shortcut that starts the app with --repair,
; next to the app's own shortcut, and removes it on uninstall. The macros run
; inside the template's Install and Uninstall sections, so they see its defines
; (PRODUCTNAME, MAINBINARYNAME, STARTMENUFOLDER) and variables
; ($AppStartMenuFolder, $UpdateMode, $ShortcutTargetMatches), and the shell
; context it set (current user, as installMode is currentUser). PRODUCTNAME is
; only defined after this file is included, so it is used inside the macros alone.

!macro NSIS_HOOK_POSTINSTALL
  ; Only where the template put the app's shortcut: when that is missing the
  ; user asked for no shortcuts (/NS, or "Do not create shortcuts").
  ; On updates the template keeps the old app shortcut, so this also adds the
  ; repair shortcut for people updating from a version without it.
  !if "${STARTMENUFOLDER}" != ""
    ${If} ${FileExists} "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      CreateShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME} Repair.lnk" \
        "$INSTDIR\${MAINBINARYNAME}.exe" "--repair" "$INSTDIR\${MAINBINARYNAME}.exe" 0
    ${EndIf}
  !else
    ${If} ${FileExists} "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      CreateShortcut "$SMPROGRAMS\${PRODUCTNAME} Repair.lnk" \
        "$INSTDIR\${MAINBINARYNAME}.exe" "--repair" "$INSTDIR\${MAINBINARYNAME}.exe" 0
    ${EndIf}
  !endif
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Like the template's own shortcuts: kept when uninstalling for an update,
  ; and only deleted when it still points at this installation.
  ${If} $UpdateMode <> 1
    !insertmacro SetContext
    ${If} $AppStartMenuFolder != ""
      !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME} Repair.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
      Pop $ShortcutTargetMatches
      ${If} $ShortcutTargetMatches = 1
        Delete "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME} Repair.lnk"
        ; the template could not remove the folder while this shortcut was in it
        RMDir "$SMPROGRAMS\$AppStartMenuFolder"
      ${EndIf}
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME} Repair.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      Delete "$SMPROGRAMS\${PRODUCTNAME} Repair.lnk"
    ${EndIf}
  ${EndIf}
!macroend
