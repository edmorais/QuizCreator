// A aplicação é a mesma da versão web (pasta dist/). O Rust só abre a janela e
// liga os plugins que a página usa para gravar ficheiros: a janela «Guardar como»
// (dialog) e a escrita do ficheiro escolhido (fs).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("não foi possível arrancar o Quiz Creator");
}
