// Em release, não abrir uma janela de consola atrás da aplicação.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    quiz_creator_lib::run()
}
