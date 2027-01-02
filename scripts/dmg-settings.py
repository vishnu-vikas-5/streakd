# The Mac install window: where the icons sit and what is drawn behind them.
# Used by dmgbuild: dmgbuild -s scripts/dmg-settings.py -D app=... Streakd out.dmg
app = defines["app"]  # noqa: F821 (dmgbuild provides it)
files = [app]
symlinks = {"Applications": "/Applications"}
background = "src-tauri/installer/dmg.png"  # picks up dmg@2x.png for sharp screens
window_rect = ((200, 160), (660, 508))
default_view = "icon-view"
icon_size = 112
text_size = 13
icon_locations = {"Streakd.app": (160, 160), "Applications": (500, 160)}
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
format = "UDZO"
