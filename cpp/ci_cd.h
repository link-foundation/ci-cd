#pragma once
#include "policy.h"
#include <errno.h>
#include <limits.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>

extern char **environ;

static inline int ci_policy(int argc, char **args) {
    if (argc != 5) return 2;
    int inputs[3];
    for (int i = 0; i < 3; i++) {
        const char *s = args[i + 2];
        if (!*s || (*s == '0' && s[1]) || strspn(s, "0123456789") != strlen(s)) return 2;
        errno = 0;
        long value = strtol(s, NULL, 10);
        if (errno || value > 2147483647) return 2;
        inputs[i] = (int)value;
    }
    int (*policy)(int,int,int) = NULL;
    if (!strcmp(args[1], "pipelineStatus")) policy = pipeline_status;
    if (!strcmp(args[1], "changeScope")) policy = change_scope;
    if (!strcmp(args[1], "releaseDecision")) policy = release_decision;
    if (!strcmp(args[1], "versionBump")) policy = version_bump;
    if (!policy) return 2;
    printf("%d\n", policy(inputs[0], inputs[1], inputs[2]));
    return 0;
}

static inline int ci_run(int argc, char **args) {
    if (argc < 0 || argc > INT_MAX - 2 || (argc && !args)) return 2;
    if (argc > 0 && !strcmp(args[0], "policy")) {
        int code = ci_policy(argc, args);
        if (code) fputs("Invalid policy arguments\n", stderr);
        return code;
    }
    char *engine = getenv("CI_CD_ENGINE");
    char node[] = "node", cli[] = "ci-cd";
    char **cmd = (char **)calloc((size_t)argc + 3, sizeof(char *));
    if (!cmd) return 2;
    int n = 0;
    if (engine) cmd[n++] = node;
    cmd[n++] = engine ? engine : cli;
    for (int i = 0; i < argc; i++) cmd[n++] = args[i];
    pid_t pid;
    int error = posix_spawnp(&pid, cmd[0], NULL, NULL, cmd, environ);
    free(cmd);
    if (error) { fprintf(stderr, "%s\n", strerror(error)); return 2; }
    int status;
    while (waitpid(pid, &status, 0) < 0) {
        if (errno != EINTR) return 2;
    }
    return WIFEXITED(status) ? WEXITSTATUS(status) : 2;
}

static inline int ci_run_task(const char *root, const char *name, int argc, char **args) {
    if (!root || !name || argc < 0 || argc > INT_MAX - 7 || (argc && !args)) return 2;
    char task[] = "task", separator[] = "--", family[] = "cpp";
    char **cmd = (char **)calloc((size_t)argc + 5, sizeof(char *));
    if (!cmd) return 2;
    size_t size = strlen(root) + sizeof("--root=");
    char *option = (char *)malloc(size);
    if (!option) { free(cmd); return 2; }
    snprintf(option, size, "--root=%s", root);
    cmd[0] = task;
    cmd[1] = option;
    cmd[2] = separator;
    cmd[3] = family;
    cmd[4] = (char *)name;
    for (int i = 0; i < argc; i++) cmd[i + 5] = args[i];
    int result = ci_run(argc + 5, cmd);
    free(option);
    free(cmd);
    return result;
}
