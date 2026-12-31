import kotlin.system.exitProcess

object Task {
    @JvmStatic
    fun main(args: Array<String>) {
        exitProcess(CiCd.runTask(args[0], "size"))
    }
}
