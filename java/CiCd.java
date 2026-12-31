import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;

public final class CiCd {
    private static int count(String value) {
        int n = Integer.parseInt(value);
        if (n < 0 || !Integer.toString(n).equals(value)) throw new IllegalArgumentException();
        return n;
    }

    public static int runTask(String root, String name, String... args) throws IOException, InterruptedException {
        var command = new ArrayList<>(Arrays.asList("task", "--root=" + root, "--", "java", name));
        command.addAll(Arrays.asList(args));
        return run(command.toArray(String[]::new));
    }

    public static int run(String... args) throws IOException, InterruptedException {
        if (args.length > 0 && args[0].equals("policy")) {
            if (args.length != 5) throw new IllegalArgumentException();
            int a = count(args[2]), b = count(args[3]), c = count(args[4]);
            int result = switch (args[1]) {
                case "pipelineStatus" -> Policy.pipelineStatus(a,b,c);
                case "versionBump" -> Policy.versionBump(a,b,c);
                case "changeScope" -> Policy.changeScope(a,b,c);
                case "releaseDecision" -> Policy.releaseDecision(a,b,c);
                default -> throw new IllegalArgumentException();
            };
            System.out.println(result);
            return 0;
        }
        var cmd = new ArrayList<String>();
        String engine = System.getenv("CI_CD_ENGINE");
        if (engine == null) cmd.add("ci-cd");
        else { cmd.add("node"); cmd.add(engine); }
        cmd.addAll(Arrays.asList(args));
        return new ProcessBuilder(cmd).inheritIO().start().waitFor();
    }

    public static void main(String[] args) throws InterruptedException {
        try {
            System.exit(run(args));
        } catch (IOException | IllegalArgumentException e) {
            System.err.println("Cannot run CI/CD command: " + e);
            System.exit(2);
        }
    }
}
