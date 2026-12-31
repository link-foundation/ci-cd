public func pipelineStatus(_ failed: Int, _ pending: Int, _ passed: Int) -> Int {
    if failed > 0 {
        return 1
    }
    if pending > 0 {
        return 2
    }
    if passed > 0 {
        return 0
    }
    return 3
}

public func changeScope(_ shared: Int, _ local: Int, _ docs: Int) -> Int {
    if shared > 0 {
        return 2
    }
    if local > 0 {
        return 2
    }
    if docs > 0 {
        return 1
    }
    return 0
}

public func releaseDecision(_ trusted: Int, _ changes: Int, _ status: Int) -> Int {
    if trusted != 1 {
        return 0
    }
    if changes < 1 {
        return 0
    }
    if status != 0 {
        return 0
    }
    return 1
}

public func versionBump(_ major: Int, _ minor: Int, _ patch: Int) -> Int {
    if major > 0 {
        return 3
    }
    if minor > 0 {
        return 2
    }
    if patch > 0 {
        return 1
    }
    return 0
}
