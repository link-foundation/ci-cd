#pragma once
static inline int pipeline_status(int failed, int pending, int passed) {
    if (failed > 0) {
        return 1;
    }
    if (pending > 0) {
        return 2;
    }
    if (passed > 0) {
        return 0;
    }
    return 3;
}

static inline int change_scope(int shared, int local, int docs) {
    if (shared > 0) {
        return 2;
    }
    if (local > 0) {
        return 2;
    }
    if (docs > 0) {
        return 1;
    }
    return 0;
}

static inline int release_decision(int trusted, int changes, int status) {
    if (trusted != 1) {
        return 0;
    }
    if (changes < 1) {
        return 0;
    }
    if (status != 0) {
        return 0;
    }
    return 1;
}

static inline int version_bump(int major, int minor, int patch) {
    if (major > 0) {
        return 3;
    }
    if (minor > 0) {
        return 2;
    }
    if (patch > 0) {
        return 1;
    }
    return 0;
}
