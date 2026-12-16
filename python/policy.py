def pipeline_status(failed, pending, passed):
    if failed > 0:
        return 1
    if pending > 0:
        return 2
    if passed > 0:
        return 0
    return 3

def change_scope(shared, local, docs):
    if shared > 0:
        return 2
    if local > 0:
        return 2
    if docs > 0:
        return 1
    return 0

def release_decision(trusted, changes, status):
    if trusted != 1:
        return 0
    if changes < 1:
        return 0
    if status != 0:
        return 0
    return 1

def version_bump(major, minor, patch):
    if major > 0:
        return 3
    if minor > 0:
        return 2
    if patch > 0:
        return 1
    return 0
