// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.

package txpool

// TxTypeSet is a set of EIP-2718 transaction type bytes (0x00-0x7f). It
// replaces the upstream uint8 bitmap, which cannot represent types above 0x07
// and therefore cannot represent MinervaPQTxType (0x4D).
type TxTypeSet [2]uint64

// TxTypes builds a TxTypeSet from the given type bytes.
func TxTypes(types ...uint8) TxTypeSet {
	var s TxTypeSet
	for _, t := range types {
		s = s.With(t)
	}
	return s
}

// With returns a copy of the set that also contains t.
func (s TxTypeSet) With(t uint8) TxTypeSet {
	s[t/64] |= 1 << (t % 64)
	return s
}

// Has reports whether t is in the set.
func (s TxTypeSet) Has(t uint8) bool {
	if t >= 128 {
		return false
	}
	return s[t/64]&(1<<(t%64)) != 0
}
