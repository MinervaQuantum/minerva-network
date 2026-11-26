//go:build !windows

package main

import "golang.org/x/sys/unix"

// doctorDiskFree returns the free bytes on the filesystem holding path.
func doctorDiskFree(path string) (uint64, bool) {
	var st unix.Statfs_t
	if err := unix.Statfs(path, &st); err != nil {
		return 0, false
	}
	return st.Bavail * uint64(st.Bsize), true
}
