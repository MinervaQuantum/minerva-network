//go:build windows

package main

// doctorDiskFree is not implemented on Windows; the disk check is skipped.
func doctorDiskFree(path string) (uint64, bool) {
	return 0, false
}
