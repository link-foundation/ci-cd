import Foundation

public enum CiCd {
    public enum Failure: Error { case invalidPolicy }

    public static func runTask(_ root: String, _ name: String, _ args: [String] = []) throws -> Int32 {
        try run(["task", "--root=" + root, "--", "swift", name] + args)
    }

    public static func run(_ args: [String]) throws -> Int32 {
        if args.first == "policy" {
            guard args.count == 5 else { throw Failure.invalidPolicy }
            let n = try args.dropFirst(2).map { raw -> Int in
                guard let count = Int32(raw), count >= 0, String(count) == raw else {
                    throw Failure.invalidPolicy
                }
                return Int(count)
            }
            let policies = [
                "pipelineStatus": pipelineStatus, "changeScope": changeScope,
                "versionBump": versionBump, "releaseDecision": releaseDecision
            ]
            guard let policy = policies[args[1]] else { throw Failure.invalidPolicy }
            print(policy(n[0], n[1], n[2]))
            return 0
        }
        let child = Process()
        child.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        let engine = ProcessInfo.processInfo.environment["CI_CD_ENGINE"]
        child.arguments = (engine.map { ["node", $0] } ?? ["ci-cd"]) + args
        try child.run()
        child.waitUntilExit()
        return child.terminationStatus
    }
}
