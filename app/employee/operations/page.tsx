'use client';
import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase-browser';
import OperationsWorkspace from '@/app/admin/access-manager/OperationsWorkspace';
export default function EmployeeOperations() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const auth = getSupabase();
    if (!auth) { setReady(true); return; }
    const { data: { subscription } } = auth.auth.onAuthStateChange((_event, session) => {
      setToken(session?.access_token ?? null); setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  return <main style={{ padding: 20 }}><a href="/">← Linkoteq</a>
    {!ready ? <p>Checking employee session…</p> : !token ? <p><a href="/customer-login?returnTo=%2Femployee%2Foperations">Employee Sign In</a></p>
      : <OperationsWorkspace token={token} employee />}
  </main>;
}
