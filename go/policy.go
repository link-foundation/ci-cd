package cicd

func PipelineStatus(failed int, pending int, passed int) int {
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

func ChangeScope(shared int, local int, docs int) int {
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

func ReleaseDecision(trusted int, changes int, status int) int {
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

func VersionBump(major int, minor int, patch int) int {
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
