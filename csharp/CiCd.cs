using System.Diagnostics;

public static class CiCd
{
    static int Count(string s) =>
        int.TryParse(s, out int n) && n >= 0 && n.ToString() == s
            ? n : throw new ArgumentException("Invalid count");

    public static int RunTask(string root, string name, params string[] args) =>
        Run(["task", "--root=" + root, "--", "csharp", name, .. args]);

    public static int Run(params string[] args)
    {
        if (args.FirstOrDefault() == "policy")
        {
            if (args.Length != 5) throw new ArgumentException("Expected policy and three counts");
            int a = Count(args[2]), b = Count(args[3]), c = Count(args[4]);
            Console.WriteLine(args[1] switch {
                "pipelineStatus" => Policy.PipelineStatus(a,b,c),
                "versionBump" => Policy.VersionBump(a,b,c),
                "changeScope" => Policy.ChangeScope(a,b,c),
                "releaseDecision" => Policy.ReleaseDecision(a,b,c),
                _ => throw new ArgumentException("Invalid policy")
            });
            return 0;
        }
        var engine = Environment.GetEnvironmentVariable("CI_CD_ENGINE");
        var info = new ProcessStartInfo(engine == null ? "ci-cd" : "node") { UseShellExecute = false };
        if (engine != null) info.ArgumentList.Add(engine);
        foreach (var arg in args) info.ArgumentList.Add(arg);
        using var child = Process.Start(info);
        child.WaitForExit();
        return child.ExitCode;
    }

    static int Main(string[] args)
    {
        try { return Run(args); }
        catch (Exception e) { Console.Error.WriteLine(e.Message); return 2; }
    }
}
