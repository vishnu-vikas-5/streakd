import WidgetKit

@_cdecl("streakd_reload_widgets")
public func reloadWidgets() {
    WidgetCenter.shared.reloadAllTimelines()
}
