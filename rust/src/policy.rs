pub fn pipeline_status(failed: i64, pending: i64, passed: i64) -> i64 {
    if failed > 0 {
        return 1;
    }
    if pending > 0 {
        return 2;
    }
    if passed > 0 {
        return 0;
    }
    3
}

pub fn change_scope(shared: i64, local: i64, docs: i64) -> i64 {
    if shared > 0 {
        return 2;
    }
    if local > 0 {
        return 2;
    }
    if docs > 0 {
        return 1;
    }
    0
}

pub fn release_decision(trusted: i64, changes: i64, status: i64) -> i64 {
    if trusted != 1 {
        return 0;
    }
    if changes < 1 {
        return 0;
    }
    if status != 0 {
        return 0;
    }
    1
}

pub fn version_bump(major: i64, minor: i64, patch: i64) -> i64 {
    if major > 0 {
        return 3;
    }
    if minor > 0 {
        return 2;
    }
    if patch > 0 {
        return 1;
    }
    0
}
