// Package hashladder implements MHL-1, the Minerva hash-ladder signature
// scheme: XMSS^MT (RFC 8391 structure) with keccak256 and the "simple"
// tweakable-hash instantiation, as specified in
// docs/architecture/hash-ladder-accounts.md section 1.
//
// Parameters are fixed and part of the algorithm identifier: n = 32, w = 16,
// len = 67 (64 message digits + 3 checksum digits), d = 2 layers of height 8,
// 65,536 one-time keys per public key. Everything is deterministic: the same
// seed, index and message always produce the same signature.
//
// Where the specification is silent the choice follows RFC 8391 and is noted
// in a comment at the point of use.
package hashladder

import (
	"encoding/binary"
	"errors"

	"github.com/ethereum/go-ethereum/crypto"
)

const (
	// SeedSize is the size of the master seed S.
	SeedSize = 32
	// PublicKeySize is PKseed (32) followed by the layer-1 root (32).
	PublicKeySize = 64
	// SignatureSize is idx (4) + 2 layers x (67 chain values + 8 auth nodes) x 32.
	SignatureSize = 4 + 2*(wotsLen+treeHeight)*n
	// Capacity is the number of one-time keys, 2^h with h = 16.
	Capacity = 1 << totalHeight

	n           = 32
	w           = 16
	logW        = 4
	wotsLen1    = 64
	wotsLen2    = 3
	wotsLen     = wotsLen1 + wotsLen2
	treeHeight  = 8 // h' per layer
	layers      = 2
	totalHeight = treeHeight * layers
	treeLeaves  = 1 << treeHeight

	adrsSize = 32

	typeWotsHash = 0
	typeWotsPK   = 1
	typeTree     = 2
	typeWotsPRF  = 5
)

var (
	ErrSeedSize      = errors.New("hashladder: seed must be 32 bytes")
	ErrIndexRange    = errors.New("hashladder: leaf index out of range")
	ErrContextLength = errors.New("hashladder: context longer than 255 bytes")

	skSeedPrefix = []byte("MHL1-SK")
	pkSeedPrefix = []byte("MHL1-PK")
)

// adrs is the 32-byte hash address:
// layer (4) | tree (12) | type (4) | keypair (4) | chain or treeHeight (4) | hash or treeIndex (4),
// all big-endian.
type adrs [adrsSize]byte

func (a *adrs) setLayer(v uint32)      { binary.BigEndian.PutUint32(a[0:4], v) }
func (a *adrs) setTree(v uint64)       { clear(a[4:16]); binary.BigEndian.PutUint64(a[8:16], v) }
func (a *adrs) setType(v uint32)       { binary.BigEndian.PutUint32(a[16:20], v) }
func (a *adrs) setKeyPair(v uint32)    { binary.BigEndian.PutUint32(a[20:24], v) }
func (a *adrs) setChain(v uint32)      { binary.BigEndian.PutUint32(a[24:28], v) }
func (a *adrs) setHash(v uint32)       { binary.BigEndian.PutUint32(a[28:32], v) }
func (a *adrs) setTreeHeight(v uint32) { a.setChain(v) }
func (a *adrs) setTreeIndex(v uint32)  { a.setHash(v) }

// hasher accumulates keccak256 inputs without allocating per call.
type hasher struct {
	buf []byte
}

func newHasher() *hasher { return &hasher{buf: make([]byte, 0, n+adrsSize+wotsLen*n)} }

// tweak computes keccak256(seed || ADRS || parts...).
func (h *hasher) tweak(seed []byte, a *adrs, parts ...[]byte) []byte {
	h.buf = h.buf[:0]
	h.buf = append(h.buf, seed...)
	h.buf = append(h.buf, a[:]...)
	for _, p := range parts {
		h.buf = append(h.buf, p...)
	}
	return crypto.Keccak256(h.buf)
}

// deriveSeeds returns SKseed = keccak256("MHL1-SK" || S) and PKseed = keccak256("MHL1-PK" || S).
func deriveSeeds(seed []byte) (skSeed, pkSeed []byte, err error) {
	if len(seed) != SeedSize {
		return nil, nil, ErrSeedSize
	}
	return crypto.Keccak256(skSeedPrefix, seed), crypto.Keccak256(pkSeedPrefix, seed), nil
}

// hmsg computes keccak256(byte(len(ctx)) || ctx || PKseed || root || M).
func hmsg(ctx, pkSeed, root, message []byte) []byte {
	return crypto.Keccak256([]byte{byte(len(ctx))}, ctx, pkSeed, root, message)
}

// digits splits a 32-byte value into 64 base-16 digits (most significant nibble
// first) and appends the 3 checksum digits of RFC 8391 section 3.1.5:
// csum = sum(15 - d_i), shifted left by 4 so that its 12 bits fill the top of
// two bytes, then base_w over those two bytes.
func digits(d []byte, out *[wotsLen]uint8) {
	csum := 0
	for i := 0; i < n; i++ {
		hi, lo := d[i]>>4, d[i]&0x0f
		out[2*i] = hi
		out[2*i+1] = lo
		csum += (w - 1 - int(hi)) + (w - 1 - int(lo))
	}
	csum <<= 4
	out[wotsLen1] = uint8((csum >> 12) & 0x0f)
	out[wotsLen1+1] = uint8((csum >> 8) & 0x0f)
	out[wotsLen1+2] = uint8((csum >> 4) & 0x0f)
}

// chain applies F steps start .. start+steps-1 to x in place. a must already
// carry layer, tree, keypair and chain; its type is forced to WOTS_HASH.
func (h *hasher) chain(pkSeed []byte, a *adrs, x []byte, start, steps uint32) {
	a.setType(typeWotsHash)
	for j := start; j < start+steps; j++ {
		a.setHash(j)
		copy(x, h.tweak(pkSeed, a, x))
	}
}

// wotsSecret returns sk_i = PRF(SKseed, ADRS{type=WOTS_PRF, keypair, chain=i, hash=0}).
func (h *hasher) wotsSecret(skSeed []byte, a *adrs, i uint32) []byte {
	a.setType(typeWotsPRF)
	a.setChain(i)
	a.setHash(0)
	return crypto.Keccak256(skSeed, a[:])
}

// wotsLeaf computes the compressed WOTS public key (the tree leaf) of keypair
// kp in the tree/layer carried by a.
func (h *hasher) wotsLeaf(skSeed, pkSeed []byte, a *adrs, kp uint32) []byte {
	a.setKeyPair(kp)
	pks := make([]byte, wotsLen*n)
	for i := uint32(0); i < wotsLen; i++ {
		sk := h.wotsSecret(skSeed, a, i)
		a.setChain(i)
		h.chain(pkSeed, a, sk, 0, w-1)
		copy(pks[int(i)*n:], sk)
	}
	return h.compress(pkSeed, a, kp, pks)
}

// compress computes T(PKseed, ADRS{type=WOTS_PK, keypair=kp, chain=0, hash=0}, pk_0 || ... || pk_66).
func (h *hasher) compress(pkSeed []byte, a *adrs, kp uint32, pks []byte) []byte {
	a.setType(typeWotsPK)
	a.setKeyPair(kp)
	a.setChain(0)
	a.setHash(0)
	return h.tweak(pkSeed, a, pks)
}

// node computes H(PKseed, ADRS{type=TREE, keypair=0, treeHeight=z, treeIndex=x}, left || right).
func (h *hasher) node(pkSeed []byte, a *adrs, z, x uint32, left, right []byte) []byte {
	a.setType(typeTree)
	a.setKeyPair(0)
	a.setTreeHeight(z)
	a.setTreeIndex(x)
	return h.tweak(pkSeed, a, left, right)
}

// treeRoot computes every leaf of the tree addressed by a (layer and tree set),
// returns its root and the authentication path of leaf kp (8 sibling nodes,
// bottom up). Leaves are compressed WOTS keys at height 0; the node at height
// z, index x hashes the nodes 2x and 2x+1 of height z-1.
func (h *hasher) treeRoot(skSeed, pkSeed []byte, a *adrs, kp uint32) (root []byte, auth [treeHeight][]byte) {
	level := make([][]byte, treeLeaves)
	for i := uint32(0); i < treeLeaves; i++ {
		level[i] = h.wotsLeaf(skSeed, pkSeed, a, i)
	}
	idx := kp
	for z := uint32(1); z <= treeHeight; z++ {
		auth[z-1] = level[idx^1]
		next := make([][]byte, len(level)/2)
		for x := range next {
			next[x] = h.node(pkSeed, a, z, uint32(x), level[2*x], level[2*x+1])
		}
		level = next
		idx >>= 1
	}
	return level[0], auth
}

// GenerateKey derives the MHL-1 public key PKseed || root from a 32-byte master
// seed. It computes the 256 layer-1 one-time keys and their tree.
func GenerateKey(seed []byte) ([]byte, error) {
	skSeed, pkSeed, err := deriveSeeds(seed)
	if err != nil {
		return nil, err
	}
	h := newHasher()
	var a adrs
	a.setLayer(layers - 1)
	a.setTree(0)
	root, _ := h.treeRoot(skSeed, pkSeed, &a, 0)
	pk := make([]byte, 0, PublicKeySize)
	pk = append(pk, pkSeed...)
	pk = append(pk, root...)
	return pk, nil
}

// wotsSign writes the 67 chain values signing the 32-byte digest d with
// keypair kp of the tree/layer carried by a.
func (h *hasher) wotsSign(skSeed, pkSeed []byte, a *adrs, kp uint32, d []byte, out []byte) {
	var dg [wotsLen]uint8
	digits(d, &dg)
	a.setKeyPair(kp)
	for i := uint32(0); i < wotsLen; i++ {
		sk := h.wotsSecret(skSeed, a, i)
		a.setChain(i)
		h.chain(pkSeed, a, sk, 0, uint32(dg[i]))
		copy(out[int(i)*n:], sk)
	}
}

// Sign produces the MHL-1 signature of message under leaf idx with the given
// context (at most 255 bytes). idx must be below Capacity; callers bind it to
// the account nonce, the one-time safety rule of the protocol.
func Sign(seed []byte, idx uint32, message []byte, context []byte) ([]byte, error) {
	skSeed, pkSeed, err := deriveSeeds(seed)
	if err != nil {
		return nil, err
	}
	if idx >= Capacity {
		return nil, ErrIndexRange
	}
	if len(context) > 255 {
		return nil, ErrContextLength
	}
	h := newHasher()

	// Layer-1 root is the public root; needed for Hmsg and the layer-1 auth path.
	var a1 adrs
	a1.setLayer(layers - 1)
	a1.setTree(0)
	k1 := idx >> treeHeight
	root, auth1 := h.treeRoot(skSeed, pkSeed, &a1, k1)

	// Layer 0: tree idx >> 8, keypair idx & 0xff, signs D0.
	t0 := uint64(idx >> treeHeight)
	k0 := idx & (treeLeaves - 1)
	var a0 adrs
	a0.setLayer(0)
	a0.setTree(t0)
	r0, auth0 := h.treeRoot(skSeed, pkSeed, &a0, k0)
	d0 := hmsg(context, pkSeed, root, message)

	sig := make([]byte, SignatureSize)
	binary.BigEndian.PutUint32(sig[0:4], idx)
	off := 4
	a0.setLayer(0)
	a0.setTree(t0)
	h.wotsSign(skSeed, pkSeed, &a0, k0, d0, sig[off:off+wotsLen*n])
	off += wotsLen * n
	for _, nd := range auth0 {
		copy(sig[off:], nd)
		off += n
	}
	// Layer 1 signs r0 directly: r0 is already 32 bytes, no Hmsg.
	a1.setLayer(layers - 1)
	a1.setTree(0)
	h.wotsSign(skSeed, pkSeed, &a1, k1, r0, sig[off:off+wotsLen*n])
	off += wotsLen * n
	for _, nd := range auth1 {
		copy(sig[off:], nd)
		off += n
	}
	return sig, nil
}

// SignatureIndex returns the leaf index carried by signature without verifying
// it. ok is false when the signature has the wrong length or the index is out
// of range.
func SignatureIndex(signature []byte) (idx uint32, ok bool) {
	if len(signature) != SignatureSize {
		return 0, false
	}
	idx = binary.BigEndian.Uint32(signature[0:4])
	return idx, idx < Capacity
}

// wotsPKFromSig recovers the compressed WOTS public key (leaf) from the 67
// chain values in sig for digest d, by completing each chain to w-1 steps.
func (h *hasher) wotsPKFromSig(pkSeed []byte, a *adrs, kp uint32, d, sig []byte, scratch []byte) []byte {
	var dg [wotsLen]uint8
	digits(d, &dg)
	a.setKeyPair(kp)
	for i := uint32(0); i < wotsLen; i++ {
		x := scratch[int(i)*n : int(i+1)*n]
		copy(x, sig[int(i)*n:int(i+1)*n])
		a.setChain(i)
		h.chain(pkSeed, a, x, uint32(dg[i]), uint32(w-1-dg[i]))
	}
	return h.compress(pkSeed, a, kp, scratch)
}

// climb recomputes the tree root from leaf at index kp with the 8 auth nodes.
func (h *hasher) climb(pkSeed []byte, a *adrs, kp uint32, leaf []byte, auth []byte) []byte {
	node := leaf
	idx := kp
	for z := uint32(1); z <= treeHeight; z++ {
		sib := auth[int(z-1)*n : int(z)*n]
		if idx&1 == 1 {
			node = h.node(pkSeed, a, z, idx>>1, sib, node)
		} else {
			node = h.node(pkSeed, a, z, idx>>1, node, sib)
		}
		idx >>= 1
	}
	return node
}

// Verify reports whether signature is a valid MHL-1 signature of message with
// context under publicKey. It never panics on malformed input.
func Verify(publicKey, message, context, signature []byte) bool {
	if len(publicKey) != PublicKeySize || len(signature) != SignatureSize || len(context) > 255 {
		return false
	}
	idx, ok := SignatureIndex(signature)
	if !ok {
		return false
	}
	pkSeed, root := publicKey[:n], publicKey[n:]
	h := newHasher()
	scratch := make([]byte, wotsLen*n)

	off := 4
	wots0 := signature[off : off+wotsLen*n]
	off += wotsLen * n
	auth0 := signature[off : off+treeHeight*n]
	off += treeHeight * n
	wots1 := signature[off : off+wotsLen*n]
	off += wotsLen * n
	auth1 := signature[off : off+treeHeight*n]

	t0 := uint64(idx >> treeHeight)
	k0 := idx & (treeLeaves - 1)
	k1 := idx >> treeHeight

	d0 := hmsg(context, pkSeed, root, message)
	var a0 adrs
	a0.setLayer(0)
	a0.setTree(t0)
	leaf0 := h.wotsPKFromSig(pkSeed, &a0, k0, d0, wots0, scratch)
	r0 := h.climb(pkSeed, &a0, k0, leaf0, auth0)

	var a1 adrs
	a1.setLayer(layers - 1)
	a1.setTree(0)
	leaf1 := h.wotsPKFromSig(pkSeed, &a1, k1, r0, wots1, scratch)
	r1 := h.climb(pkSeed, &a1, k1, leaf1, auth1)

	return constantTimeEqual(r1, root)
}

func constantTimeEqual(a, b []byte) bool {
	if len(a) != len(b) {
		return false
	}
	var v byte
	for i := range a {
		v |= a[i] ^ b[i]
	}
	return v == 0
}
