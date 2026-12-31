import kotlin.system.exitProcess

object CiCd {
    fun runTask(root: String, name: String, args: List<String> = emptyList()): Int =
        run(listOf("task", "--root=$root", "--", "kotlin", name) + args)

    fun run(args: List<String>): Int {
        if (args.firstOrNull() == "policy") {
            require(args.size == 5)
            val (a, b, c) = args.drop(2).map {
                val n = it.toInt()
                require(n >= 0 && n.toString() == it)
                n
            }
            val result = when (args[1]) {
                "pipelineStatus" -> pipelineStatus(a,b,c)
                "versionBump" -> versionBump(a,b,c)
                "changeScope" -> changeScope(a,b,c)
                "releaseDecision" -> releaseDecision(a,b,c)
                else -> throw IllegalArgumentException("Invalid policy")
            }
            println(result)
            return 0
        }
        val engine = System.getenv("CI_CD_ENGINE")?.let { listOf("node",it) } ?: listOf("ci-cd")
        return ProcessBuilder(engine + args).inheritIO().start().waitFor()
    }
}

fun main(args: Array<String>) {
    try {
        exitProcess(CiCd.run(args.toList()))
    } catch (e: Exception) {
        System.err.println(e.message)
        exitProcess(2)
    }
}
