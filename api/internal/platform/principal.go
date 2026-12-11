package platform

import (
	"context"

	"github.com/google/uuid"
)

type Principal struct {
	UserID   uuid.UUID
	Timezone string
}

type principalKey struct{}

func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return context.WithValue(ctx, principalKey{}, p)
}

// MustPrincipal is only called behind the auth middleware, so a missing principal is a programming error.
func MustPrincipal(ctx context.Context) Principal {
	p, ok := ctx.Value(principalKey{}).(Principal)
	if !ok {
		panic("platform: no principal in context; route is missing auth middleware")
	}
	return p
}
