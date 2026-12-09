#![windows_subsystem = "windows"]

fn main() {
    if nte_dps_tool::platform::update_install::run_from_args().is_err() {
        std::process::exit(1);
    }
}
