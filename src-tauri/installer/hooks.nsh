; Words and colours for the Windows setup wizard. Tauri's own installer script
; includes this file before it builds its pages.
!define MUI_BGCOLOR "FFF8EA"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_TEXTCOLOR "2B211C"
!define MUI_INSTFILESPAGE_COLORS "2B211C FFF8EA"
!define MUI_INSTFILESPAGE_PROGRESSBAR "colored"
!define MUI_ABORTWARNING
!define MUI_ABORTWARNING_TEXT "Streakd isn't installed yet. Stop setting it up?"

!define MUI_WELCOMEPAGE_TITLE "Let's set up your desk"
!define MUI_WELCOMEPAGE_TEXT "Streakd keeps your tasks, focus time and streak in one place.$\r$\n$\r$\nThis takes a few seconds. When it opens, a short tour shows you around.$\r$\n$\r$\nChoose Next to begin."

!define MUI_DIRECTORYPAGE_TEXT_TOP "Streakd will go in this folder. Most people leave it as it is."

!define MUI_FINISHPAGE_TITLE "Your desk is ready"
!define MUI_FINISHPAGE_TEXT "Streakd is installed.$\r$\n$\r$\nFrom any app, press Ctrl+Shift+Space to open it and type a task."
!define MUI_FINISHPAGE_RUN_TEXT "Open Streakd and take the tour"
