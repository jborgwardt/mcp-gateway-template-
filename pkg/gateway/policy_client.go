package gateway

import (
	"context"

	"github.com/jborgwardt/mcp-gateway-template-/pkg/policy"
)

func newPolicyClient(ctx context.Context) policy.Client {
	return policy.NewDefaultClient(ctx)
}
