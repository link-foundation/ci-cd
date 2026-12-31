mod policy;
pub use policy::*;

use std::{env, io, process::Command};

/// Run a packaged Rust pipeline task with literal arguments.
pub fn run_task(root: &str, name: &str, args: &[String]) -> io::Result<i32> {
    let mut command = vec![
        "task".into(),
        format!("--root={root}"),
        "--".into(),
        "rust".into(),
        name.into(),
    ];
    command.extend_from_slice(args);
    run(&command)
}

/// Execute a policy locally or invoke the shared repository engine with inherited streams.
pub fn run(args: &[String]) -> io::Result<i32> {
    if args.first().map(String::as_str) == Some("policy") {
        let invalid = || io::Error::new(io::ErrorKind::InvalidInput, "Invalid policy arguments");
        let [_, name, a, b, c] = args else {
            return Err(invalid());
        };
        let count = |s: &str| {
            let value = s.parse::<i32>().map_err(|_| invalid())?;
            if value < 0 || s != value.to_string() {
                return Err(invalid());
            }
            Ok(i64::from(value))
        };
        let evaluate = match name.as_str() {
            "pipelineStatus" => pipeline_status,
            "changeScope" => change_scope,
            "versionBump" => version_bump,
            "releaseDecision" => release_decision,
            _ => return Err(invalid()),
        };
        println!("{}", evaluate(count(a)?, count(b)?, count(c)?));
        return Ok(0);
    }
    let mut command = if let Some(path) = env::var_os("CI_CD_ENGINE") {
        let mut node = Command::new("node");
        node.arg(path);
        node
    } else {
        Command::new("ci-cd")
    };
    Ok(command.args(args).status()?.code().unwrap_or(2))
}

#[test]
fn rejects_empty_or_untrusted_release() {
    assert_eq!(pipeline_status(0, 0, 0), 3);
    assert_eq!(release_decision(0, 1, 0), 0);
}
