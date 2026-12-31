// Package cicd exposes native CI policy and a client for the shared repository engine.
package cicd

import (
	"fmt"
	"os"
	"os/exec"
	"strconv"
)

var policies = map[string]func(int, int, int) int{
	"pipelineStatus": PipelineStatus, "changeScope": ChangeScope,
	"versionBump": VersionBump, "releaseDecision": ReleaseDecision,
}

// RunTask executes a packaged Go pipeline task with literal arguments.
func RunTask(root, name string, args ...string) (int, error) {
	return Run(append([]string{"task", "--root=" + root, "--", "go", name}, args...))
}

func Run(args []string) (int, error) {
	if len(args) > 0 && args[0] == "policy" {
		invalid := fmt.Errorf("invalid policy arguments")
		if len(args) != 5 || policies[args[1]] == nil {
			return 2, invalid
		}
		var n [3]int
		for i, s := range args[2:] {
			v, err := strconv.Atoi(s)
			if err != nil || v < 0 || v > 2147483647 || strconv.Itoa(v) != s {
				return 2, invalid
			}
			n[i] = v
		}
		fmt.Println(policies[args[1]](n[0], n[1], n[2]))
		return 0, nil
	}
	cmd := exec.Command("ci-cd", args...)
	if engine := os.Getenv("CI_CD_ENGINE"); engine != "" {
		cmd = exec.Command("node", append([]string{engine}, args...)...)
	}
	cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		if failed, ok := err.(*exec.ExitError); ok {
			return failed.ExitCode(), nil
		}
		return 2, err
	}
	return 0, nil
}
