//go:build linux && lxdhost

// Build in LXD 5.21.11. Run only from the new instance's storage directory.
package main

import (
	"github.com/canonical/lxd/shared"
	"log"
)

func main() {
	for _, role := range []string{"agent", "agent-client"} {
		if err := shared.FindOrGenCert(role+".crt", role+".key", role == "agent-client", shared.CertOptions{}); err != nil {
			log.Fatal(err)
		}
	}
}
