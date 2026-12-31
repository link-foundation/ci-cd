#include "ci_cd.h"

int main(int argc, char **argv) {
    return ci_run(argc - 1, argv + 1);
}
