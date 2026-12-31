fn main() -> std::io::Result<()> {
    let root = std::env::args().nth(1).expect("project directory");
    std::process::exit(ci_cd::run_task(
        &root,
        "check-required-docs",
        &["--list".into()],
    )?)
}
