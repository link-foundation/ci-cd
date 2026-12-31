#include "../../cpp/ci_cd.h"

int main(int argc, char **argv) {
    if (argc != 2) return 2;
    return ci_run_task(argv[1], "size", 0, NULL);
}
