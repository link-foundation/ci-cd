fn main() {
    let args: Vec<_> = std::env::args().skip(1).collect();
    std::process::exit(ci_cd::run(&args).unwrap_or_else(|error| {
        eprintln!("{error}");
        2
    }));
}
