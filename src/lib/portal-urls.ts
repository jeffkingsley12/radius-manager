// Centralized portal URL helper — prevents routing inconsistencies.
// All portal link construction goes through this module so if the URL
// scheme changes (e.g., subdomains in production), only this file changes.

export type PortalType = 'admin' | 'operator' | 'agent' | 'client'

export function portalUrl(type: PortalType, slug?: string): string {
  switch (type) {
    case 'admin':
      return '/'
    case 'operator':
      return `/?portal=${encodeURIComponent(slug ?? '')}`
    case 'agent':
      return `/?agent=${encodeURIComponent(slug ?? '')}`
    case 'client':
      return `/?client=${encodeURIComponent(slug ?? '')}`
  }
}

// Get the full origin URL for display/copy purposes.
// Resolved on the client side (after mount) to avoid hydration mismatches.
export function fullPortalUrl(type: PortalType, slug?: string): string {
  if (typeof window === 'undefined') return portalUrl(type, slug)
  return window.location.origin + portalUrl(type, slug)
}
