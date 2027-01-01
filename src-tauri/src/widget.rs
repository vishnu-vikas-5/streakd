//! Tells macOS to redraw the widget. WidgetKit is Swift-only, so this loads a
//! small Swift library shipped inside the app. Without it (in development),
//! nothing happens.
use std::{ffi::CString, os::unix::ffi::OsStrExt, sync::OnceLock};

type Reload = extern "C" fn();

pub fn reload() {
    static RELOAD: OnceLock<Option<Reload>> = OnceLock::new();
    if let Some(f) = RELOAD.get_or_init(load) {
        f();
    }
}

fn load() -> Option<Reload> {
    let exe = std::env::current_exe().ok()?;
    let lib = exe.parent()?.parent()?.join("Frameworks/libStreakdBridge.dylib");
    let lib = CString::new(lib.as_os_str().as_bytes()).ok()?;
    // SAFETY: the library is our own; the symbol is a C function with no
    // arguments or result, and the handle is never closed.
    unsafe {
        let handle = libc::dlopen(lib.as_ptr(), libc::RTLD_NOW);
        if handle.is_null() {
            return None;
        }
        let symbol = libc::dlsym(handle, c"streakd_reload_widgets".as_ptr());
        (!symbol.is_null()).then(|| std::mem::transmute::<*mut libc::c_void, Reload>(symbol))
    }
}
