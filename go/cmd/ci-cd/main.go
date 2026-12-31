package main

import (
	"fmt"
	"github.com/link-foundation/ci-cd/go"
	"os"
)

func main() {
	code, err := cicd.Run(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
	}
	os.Exit(code)
}
