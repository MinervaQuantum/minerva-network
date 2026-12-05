package hashladder

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto"
)

var (
	testSeed    = crypto.Keccak256([]byte("MHL1 test vector seed"))
	testContext = []byte("MINERVA_PQ_TX_V1")
	vectorIdx   = []uint32{0, 1, 255, 256, 4095, 65535}
)

func vectorMessage(idx uint32) []byte {
	return crypto.Keccak256([]byte(fmt.Sprintf("mhl1 message %d", idx)))
}

func mustSign(t *testing.T, idx uint32, msg []byte) []byte {
	t.Helper()
	sig, err := Sign(testSeed, idx, msg, testContext)
	if err != nil {
		t.Fatalf("Sign(%d): %v", idx, err)
	}
	if len(sig) != SignatureSize {
		t.Fatalf("signature size %d, want %d", len(sig), SignatureSize)
	}
	return sig
}

func TestSizes(t *testing.T) {
	if SignatureSize != 4804 || PublicKeySize != 64 || Capacity != 65536 {
		t.Fatalf("unexpected constants: sig %d pk %d cap %d", SignatureSize, PublicKeySize, Capacity)
	}
}

func TestRoundTrip(t *testing.T) {
	pk, err := GenerateKey(testSeed)
	if err != nil {
		t.Fatal(err)
	}
	for _, idx := range []uint32{0, 255, 256, 65535} {
		msg := vectorMessage(idx)
		sig := mustSign(t, idx, msg)
		if got, ok := SignatureIndex(sig); !ok || got != idx {
			t.Fatalf("SignatureIndex = %d,%v want %d", got, ok, idx)
		}
		if !Verify(pk, msg, testContext, sig) {
			t.Fatalf("valid signature rejected at idx %d", idx)
		}
	}
}

func TestRejections(t *testing.T) {
	pk, _ := GenerateKey(testSeed)
	msg := vectorMessage(7)
	sig := mustSign(t, 7, msg)

	t.Run("tampered message", func(t *testing.T) {
		m := append([]byte{}, msg...)
		m[0] ^= 1
		if Verify(pk, m, testContext, sig) {
			t.Fatal("accepted")
		}
	})
	t.Run("tampered signature byte", func(t *testing.T) {
		for _, pos := range []int{4, 4 + 66*n + 5, 4 + wotsLen*n + 3, SignatureSize - 1} {
			s := append([]byte{}, sig...)
			s[pos] ^= 1
			if Verify(pk, msg, testContext, s) {
				t.Fatalf("accepted with byte %d flipped", pos)
			}
		}
	})
	t.Run("wrong idx field", func(t *testing.T) {
		s := append([]byte{}, sig...)
		s[3] = 8 // idx 7 -> 8: a different leaf, same chains
		if Verify(pk, msg, testContext, s) {
			t.Fatal("accepted")
		}
	})
	t.Run("idx out of range", func(t *testing.T) {
		if _, err := Sign(testSeed, Capacity, msg, testContext); err != ErrIndexRange {
			t.Fatalf("Sign err = %v", err)
		}
		s := append([]byte{}, sig...)
		s[0], s[1] = 0, 1 // idx 65536+7
		if Verify(pk, msg, testContext, s) {
			t.Fatal("accepted out-of-range idx")
		}
		if _, ok := SignatureIndex(s); ok {
			t.Fatal("SignatureIndex ok for out-of-range idx")
		}
	})
	t.Run("wrong lengths", func(t *testing.T) {
		if Verify(pk, msg, testContext, sig[:SignatureSize-1]) || Verify(pk, msg, testContext, append(sig, 0)) {
			t.Fatal("accepted wrong signature length")
		}
		if Verify(pk[:63], msg, testContext, sig) || Verify(append(pk, 0), msg, testContext, sig) {
			t.Fatal("accepted wrong public key length")
		}
		if Verify(nil, nil, nil, nil) {
			t.Fatal("accepted nil input")
		}
		if _, err := GenerateKey(testSeed[:31]); err != ErrSeedSize {
			t.Fatalf("GenerateKey err = %v", err)
		}
		if _, err := Sign(testSeed, 0, msg, bytes.Repeat([]byte{1}, 256)); err != ErrContextLength {
			t.Fatalf("Sign long context err = %v", err)
		}
	})
	t.Run("wrong context", func(t *testing.T) {
		if Verify(pk, msg, []byte("OTHER"), sig) {
			t.Fatal("accepted")
		}
	})
	t.Run("wrong key", func(t *testing.T) {
		other, _ := GenerateKey(crypto.Keccak256([]byte("other seed")))
		if Verify(other, msg, testContext, sig) {
			t.Fatal("accepted")
		}
	})
}

func TestDeterminism(t *testing.T) {
	pk1, _ := GenerateKey(testSeed)
	pk2, _ := GenerateKey(testSeed)
	if !bytes.Equal(pk1, pk2) {
		t.Fatal("GenerateKey not deterministic")
	}
	msg := vectorMessage(300)
	s1 := mustSign(t, 300, msg)
	s2 := mustSign(t, 300, msg)
	if !bytes.Equal(s1, s2) {
		t.Fatal("Sign not deterministic")
	}
}

func TestDigitsChecksum(t *testing.T) {
	var dg [wotsLen]uint8
	digits(make([]byte, 32), &dg) // all zero digits: csum = 64*15 = 960, <<4 = 15360 = 0x3C00
	if dg[64] != 0x3 || dg[65] != 0xC || dg[66] != 0x0 {
		t.Fatalf("checksum digits for zero digest = %v", dg[64:])
	}
	digits(bytes.Repeat([]byte{0xff}, 32), &dg) // csum 0
	if dg[64] != 0 || dg[65] != 0 || dg[66] != 0 {
		t.Fatalf("checksum digits for 0xff digest = %v", dg[64:])
	}
}

// vectorFile is the shared vector shape written by this package and by the
// TypeScript reference.
type vectorFile struct {
	Seed         string                 `json:"seed"`
	Context      string                 `json:"context"`
	PublicKey    string                 `json:"publicKey"`
	Cases        []vectorCase           `json:"cases"`
	Intermediate map[string]interface{} `json:"intermediate,omitempty"`
}

type vectorCase struct {
	Idx       uint32 `json:"idx"`
	Message   string `json:"message"`
	Signature string `json:"signature"`
}

func unhex(t *testing.T, s string) []byte {
	t.Helper()
	b, err := hex.DecodeString(strings.TrimPrefix(strings.TrimPrefix(s, "0x"), "0X"))
	if err != nil {
		t.Fatalf("bad hex %q: %v", s, err)
	}
	return b
}

func hex0x(b []byte) string { return "0x" + hex.EncodeToString(b) }

// intermediates recomputes the debugging values for idx 0 under the test seed.
func intermediates() map[string]interface{} {
	skSeed, pkSeed, _ := deriveSeeds(testSeed)
	pk, _ := GenerateKey(testSeed)
	root := pk[n:]
	h := newHasher()
	msg := vectorMessage(0)
	d0 := hmsg(testContext, pkSeed, root, msg)
	var dg [wotsLen]uint8
	digits(d0, &dg)
	dgs := make([]int, wotsLen)
	for i, d := range dg {
		dgs[i] = int(d)
	}
	var a0 adrs
	a0.setLayer(0)
	a0.setTree(0)
	leaf0 := h.wotsLeaf(skSeed, pkSeed, &a0, 0)
	a0.setLayer(0)
	a0.setTree(0)
	r0, _ := h.treeRoot(skSeed, pkSeed, &a0, 0)
	var a1 adrs
	a1.setLayer(1)
	a1.setTree(0)
	leaf1 := h.wotsLeaf(skSeed, pkSeed, &a1, 0)
	return map[string]interface{}{
		"idx":        0,
		"skSeed":     hex0x(skSeed),
		"pkSeed":     hex0x(pkSeed),
		"D0":         hex0x(d0),
		"digits":     dgs,
		"layer0Leaf": hex0x(leaf0),
		"r0":         hex0x(r0),
		"layer1Leaf": hex0x(leaf1),
	}
}

// TestWriteGoVectors regenerates testdata/go-vectors.json when
// MHL1_WRITE_VECTORS=1; otherwise it checks the file matches the code.
func TestWriteGoVectors(t *testing.T) {
	pk, err := GenerateKey(testSeed)
	if err != nil {
		t.Fatal(err)
	}
	vf := vectorFile{Seed: hex0x(testSeed), Context: string(testContext), PublicKey: hex0x(pk), Intermediate: intermediates()}
	for _, idx := range vectorIdx {
		msg := vectorMessage(idx)
		sig := mustSign(t, idx, msg)
		vf.Cases = append(vf.Cases, vectorCase{Idx: idx, Message: hex0x(msg), Signature: hex0x(sig)})
	}
	path := filepath.Join("testdata", "go-vectors.json")
	if os.Getenv("MHL1_WRITE_VECTORS") == "1" {
		data, _ := json.MarshalIndent(vf, "", " ")
		if err := os.WriteFile(path, append(data, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		t.Logf("wrote %s (%d bytes)", path, len(data))
		return
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Skipf("no %s yet: %v", path, err)
	}
	var have vectorFile
	if err := json.Unmarshal(data, &have); err != nil {
		t.Fatal(err)
	}
	if have.PublicKey != vf.PublicKey {
		t.Fatalf("public key drifted from testdata: have %s want %s", vf.PublicKey, have.PublicKey)
	}
	for i, c := range have.Cases {
		if c.Signature != vf.Cases[i].Signature {
			t.Fatalf("signature for idx %d drifted from testdata", c.Idx)
		}
	}
}

// TestTypeScriptVectors cross-checks the TypeScript reference's vectors when
// that file exists.
func TestTypeScriptVectors(t *testing.T) {
	path := filepath.Join("..", "..", "..", "..", "..", "packages", "pq-native-tx", "test-vectors", "mhl1.json")
	data, err := os.ReadFile(path)
	if err != nil {
		t.Skipf("TypeScript vectors not present at %s: %v", path, err)
	}
	var vf vectorFile
	if err := json.Unmarshal(data, &vf); err != nil {
		t.Fatalf("parse %s: %v", path, err)
	}
	seed := unhex(t, vf.Seed)
	ctx := []byte(vf.Context)
	pk, err := GenerateKey(seed)
	if err != nil {
		t.Fatal(err)
	}
	if want := unhex(t, vf.PublicKey); !bytes.Equal(pk, want) {
		t.Fatalf("public key mismatch with TypeScript: go %x ts %x", pk, want)
	}
	for _, c := range vf.Cases {
		msg := unhex(t, c.Message)
		sig := unhex(t, c.Signature)
		if !Verify(pk, msg, ctx, sig) {
			t.Errorf("idx %d: TypeScript signature rejected by Go Verify", c.Idx)
		}
		ours, err := Sign(seed, c.Idx, msg, ctx)
		if err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(ours, sig) {
			t.Errorf("idx %d: Go Sign differs from TypeScript signature", c.Idx)
		}
	}
}

func BenchmarkVerify(b *testing.B) {
	pk, _ := GenerateKey(testSeed)
	msg := vectorMessage(1)
	sig, _ := Sign(testSeed, 1, msg, testContext)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if !Verify(pk, msg, testContext, sig) {
			b.Fatal("rejected")
		}
	}
}

func BenchmarkSign(b *testing.B) {
	msg := vectorMessage(1)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := Sign(testSeed, uint32(i%Capacity), msg, testContext); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkGenerateKey(b *testing.B) {
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		if _, err := GenerateKey(testSeed); err != nil {
			b.Fatal(err)
		}
	}
}

// FuzzVerify checks that Verify never panics on arbitrary input. It runs inside
// consensus, so a panic on a crafted transaction would be a chain halt.
func FuzzVerify(f *testing.F) {
	// Seeds come from the committed vectors: signing here would make every fuzz
	// worker build trees at startup (hundreds of MB), which stalls the fuzzer.
	raw, err := os.ReadFile(filepath.Join("testdata", "go-vectors.json"))
	if err != nil {
		f.Fatalf("read vectors: %v", err)
	}
	var vf struct {
		PublicKey string `json:"publicKey"`
		Context   string `json:"context"`
		Cases     []struct {
			Message   string `json:"message"`
			Signature string `json:"signature"`
		} `json:"cases"`
	}
	if err := json.Unmarshal(raw, &vf); err != nil {
		f.Fatalf("parse vectors: %v", err)
	}
	pk := common.FromHex(vf.PublicKey)
	for _, c := range vf.Cases {
		f.Add(pk, common.FromHex(c.Message), []byte(vf.Context), common.FromHex(c.Signature))
	}
	f.Add([]byte{}, []byte{}, []byte{}, []byte{})
	f.Fuzz(func(t *testing.T, pk, msg, ctx, sig []byte) {
		_ = Verify(pk, msg, ctx, sig)
		if len(sig) == SignatureSize {
			_, _ = SignatureIndex(sig)
		}
	})
}
