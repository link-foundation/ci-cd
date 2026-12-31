fun pipelineStatus(failed: Int, pending: Int, passed: Int): Int {
    if (failed > 0) {
        return 1
    }
    if (pending > 0) {
        return 2
    }
    if (passed > 0) {
        return 0
    }
    return 3
}

fun changeScope(shared: Int, local: Int, docs: Int): Int {
    if (shared > 0) {
        return 2
    }
    if (local > 0) {
        return 2
    }
    if (docs > 0) {
        return 1
    }
    return 0
}

fun releaseDecision(trusted: Int, changes: Int, status: Int): Int {
    if (trusted != 1) {
        return 0
    }
    if (changes < 1) {
        return 0
    }
    if (status != 0) {
        return 0
    }
    return 1
}

fun versionBump(major: Int, minor: Int, patch: Int): Int {
    if (major > 0) {
        return 3
    }
    if (minor > 0) {
        return 2
    }
    if (patch > 0) {
        return 1
    }
    return 0
}
