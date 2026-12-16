public static class Policy {
    public static int PipelineStatus(int failed, int pending, int passed) {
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

    public static int ChangeScope(int shared, int local, int docs) {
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

    public static int ReleaseDecision(int trusted, int changes, int status) {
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

    public static int VersionBump(int major, int minor, int patch) {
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
}
