<?php
namespace LinkFoundation\CiCd;

function pipelineStatus($failed, $pending, $passed) {
    if ($failed > 0) {
        return 1;
    }
    if ($pending > 0) {
        return 2;
    }
    if ($passed > 0) {
        return 0;
    }
    return 3;
}

function changeScope($shared, $local, $docs) {
    if ($shared > 0) {
        return 2;
    }
    if ($local > 0) {
        return 2;
    }
    if ($docs > 0) {
        return 1;
    }
    return 0;
}

function releaseDecision($trusted, $changes, $status) {
    if ($trusted !== 1) {
        return 0;
    }
    if ($changes < 1) {
        return 0;
    }
    if ($status !== 0) {
        return 0;
    }
    return 1;
}

function versionBump($major, $minor, $patch) {
    if ($major > 0) {
        return 3;
    }
    if ($minor > 0) {
        return 2;
    }
    if ($patch > 0) {
        return 1;
    }
    return 0;
}
