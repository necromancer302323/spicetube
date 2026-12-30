//go:build !windows

package main

// Only so that the rest can be tried out on a Mac
func install() bool       { return false }
func openMusic()          {}
func uninstallSoon() bool { return false }
