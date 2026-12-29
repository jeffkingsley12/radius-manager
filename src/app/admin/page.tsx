'use client'

// The super admin dashboard is a thin wrapper that renders the AdminDashboard
// component from the root page. It's a separate route (/admin) so it's not
// linked from any tenant page — only accessible by direct URL.

import { AdminDashboard } from '@/app/page'

export default function AdminPage() {
  return <AdminDashboard />
}
