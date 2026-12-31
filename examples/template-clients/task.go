package main

import (
	"log"
	"os"

	"github.com/link-foundation/ci-cd/go"
)

func main() {
	code, err := cicd.RunTask(os.Args[1], "size")
	if err != nil {
		log.Fatal(err)
	}
	os.Exit(code)
}
