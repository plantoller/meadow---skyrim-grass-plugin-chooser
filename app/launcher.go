package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
)

func main() {
	self, err := os.Executable()
	if err != nil {
		panic(err)
	}
	base := filepath.Dir(self)
	cmd := exec.Command(filepath.Join(base, "runtime", "python.exe"), "-B", "-X", "utf8", filepath.Join(base, "main.py"))
	cmd.Dir = base
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	if e := cmd.Run(); e != nil {
		fmt.Println(e, "Press Enter to close.")
		fmt.Scanln()
	}
}
