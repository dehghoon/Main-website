"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./requests.module.css";
import { getSupabase } from "../../../lib/supabase-browser";

export type CatalogPermission = {
  permission: string;
  area: string;
  label: string;
  description: string | null;
};

export type AccessRequest = {
  request_id: string;
  user_id: string;
  employee_email: string;
  status: "pending" | "approved" | "rejected";
  requested_at: string;
  reviewed_at: string | null;
  review_note: string | null;
  permissions: string[];
};

async function accessToken() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in as the owner to review access requests");
  return token;
}

type PreviewData = { requests: AccessRequest[]; catalog: CatalogPermission[] };

export default function AccessRequestsPanel({ preview }: { preview?: PreviewData } = {}) {
  const [requests, setRequests] = useState<AccessRequest[]>(preview?.requests ?? []);
  const [catalog, setCatalog] = useState<CatalogPermission[]>(preview?.catalog ?? []);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("pending");
  const [message, setMessage] = useState("");
  const [rejectEmail,setRejectEmail]=useState<Record<string,string>>({});
  const [rejectConfirmed,setRejectConfirmed]=useState<Record<string,boolean>>({});

  const load = useCallback(async () => {
    try {
      setMessage("");
      if (preview) return;
      const token = await accessToken();
      const response = await fetch("/api/access-requests", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Request failed");
      setRequests(payload.requests ?? []);
      setCatalog(payload.catalog ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed");
    }
  }, [preview]);

  useEffect(() => {
    void load();
  }, [load]);

  const catalogByArea = useMemo(() => {
    const grouped = new Map<string, CatalogPermission[]>();
    for (const permission of catalog) {
      const items = grouped.get(permission.area) ?? [];
      items.push(permission);
      grouped.set(permission.area, items);
    }
    return Array.from(grouped.entries());
  }, [catalog]);

  function toggle(requestId: string, permission: string) {
    setSelected((current) => {
      const values = new Set(current[requestId] ?? []);
      if (values.has(permission)) values.delete(permission);
      else values.add(permission);
      return { ...current, [requestId]: Array.from(values) };
    });
  }

  async function review(requestId: string, approve: boolean) {
    try {
      setBusy(requestId);
      setMessage("");
      const permissions = approve ? selected[requestId] ?? [] : [];

      if (approve && permissions.length === 0) {
        throw new Error("Select at least one permission before approval");
      }

      if (preview) {
        setRequests(current => current.map(request => request.request_id === requestId ? { ...request, status: approve ? "approved" : "rejected", permissions, review_note: notes[requestId] ?? "" } : request));
        setMessage("Preview only — no real permission was changed.");
        return;
      }
      const token = await accessToken();
      if(!approve){
        const target=requests.find(r=>r.request_id===requestId);
        if(!target||!rejectConfirmed[requestId]||rejectEmail[requestId]?.trim().toLowerCase()!==target.employee_email.toLowerCase()||(notes[requestId]??"").trim().length<3)throw Error("Confirm the exact employee email and rejection reason first.");
        const r=await fetch("/api/admin/access-manager/accounting/employee-lifecycle",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"reject",profileId:target.user_id,email:rejectEmail[requestId],reason:notes[requestId],confirm:true})});
        const result=await r.json();if(!r.ok||result.status!=="rejected")throw Error(result.error??"Reject not confirmed");await load();setMessage("Employee rejected; eligible test history removed.");return;
      }
      const response = await fetch("/api/access-requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          requestId,
          permissions,
          note: notes[requestId] ?? "",
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Request failed");

      setMessage(approve ? "Access approved." : "Access request rejected.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(null);
    }
  }

  const matches = (request: AccessRequest) => request.employee_email.toLowerCase().includes(search.trim().toLowerCase());
  const pending = requests.filter((request) => status === "pending" && request.status === "pending" && matches(request));
  const reviewed = requests.filter((request) => request.status === status && status !== "pending" && matches(request));

  return (
    <section className={styles.shell}>
      <div className={styles.toolbar}>
        <nav aria-label="Request status">{[["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"]].map(([value, label]) => <button type="button" key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>{label} ({requests.filter(r => r.status === value).length})</button>)}</nav>
        <label>Search email<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="name@example.com" /></label>
      </div>
      {message && (
        <div
          role="status"
          style={{
            padding: 12,
            border: "1px solid #cbd5e1",
            borderRadius: 10,
            marginBottom: 18,
            background: "#f8fafc",
          }}
        >
          {message}
        </div>
      )}

      <div style={{ display: "grid", gap: 18 }}>
        {status !== "pending" ? null : pending.length === 0 ? (
          <div
            style={{
              padding: 22,
              border: "1px solid #e2e8f0",
              borderRadius: 14,
            }}
          >
            No pending employee access requests.
          </div>
        ) : (
          pending.map((request) => (
            <details
              key={request.request_id}
              style={{
                padding: 22,
                border: "1px solid #cbd5e1",
                borderRadius: 14,
                background: "#fff",
              }}
            >
              <summary className={styles.requestSummary}>
                <strong style={{ fontSize: 18 }}>{request.employee_email}</strong>
                <div style={{ color: "#64748b", marginTop: 4 }}>
                  Requested {new Date(request.requested_at).toLocaleString()}
                </div>
              </summary>

              <div style={{ display: "grid", gap: 16 }}>
                {catalogByArea.map(([area, permissions]) => (
                  <fieldset
                    key={area}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                      padding: 14,
                    }}
                  >
                    <legend style={{ fontWeight: 800, padding: "0 6px" }}>
                      {area}
                    </legend>
                    <div style={{ display: "grid", gap: 10 }}>
                      {permissions.map((permission) => (
                        <label
                          key={permission.permission}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 10,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={(selected[request.request_id] ?? []).includes(
                              permission.permission,
                            )}
                            onChange={() =>
                              toggle(request.request_id, permission.permission)
                            }
                          />
                          <span>
                            <strong>{permission.label}</strong>
                            {permission.description && (
                              <span
                                style={{
                                  display: "block",
                                  color: "#64748b",
                                  fontSize: 14,
                                }}
                              >
                                {permission.description}
                              </span>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>

              <details className={styles.note}><summary>Review note</summary>
              <label
                style={{
                  display: "grid",
                  gap: 6,
                  marginTop: 16,
                  fontWeight: 700,
                }}
              >
                <span className={styles.srOnly}>Review note</span>
                <textarea
                  value={notes[request.request_id] ?? ""}
                  onChange={(event) =>
                    setNotes((current) => ({
                      ...current,
                      [request.request_id]: event.target.value,
                    }))
                  }
                  rows={3}
                  style={{
                    width: "100%",
                    padding: 10,
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    font: "inherit",
                  }}
                />
              </label></details>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                  marginTop: 16,
                }}
              >
                <button
                  type="button"
                  disabled={busy === request.request_id}
                  onClick={() => void review(request.request_id, true)}
                  style={{ padding: "10px 16px", fontWeight: 800 }}
                >
                  Approve Selected Access
                </button>
                <div style={{width:"100%"}}><label>Reject employee: type exact email<input value={rejectEmail[request.request_id]??""} onChange={e=>{setRejectEmail(v=>({...v,[request.request_id]:e.target.value}));setRejectConfirmed(v=>({...v,[request.request_id]:false}))}}/></label><label><input type="checkbox" checked={rejectConfirmed[request.request_id]??false} onChange={e=>setRejectConfirmed(v=>({...v,[request.request_id]:e.target.checked}))}/> I confirm rejection removes eligible test time and contract records; financial history requires separate review.</label></div>
                <button
                  type="button"
                  disabled={busy === request.request_id||!rejectConfirmed[request.request_id]||rejectEmail[request.request_id]?.trim().toLowerCase()!==request.employee_email.toLowerCase()||(notes[request.request_id]??"").trim().length<3}
                  onClick={() => void review(request.request_id, false)}
                  style={{ padding: "10px 16px" }}
                >
                  Reject Employee
                </button>
              </div>
            </details>
          ))
        )}
      </div>

      {reviewed.length > 0 && (
        <details open style={{ marginTop: 28 }}>
          <summary style={{ cursor: "pointer", fontWeight: 800 }}>
            Reviewed requests ({reviewed.length})
          </summary>
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {reviewed.map((request) => (
              <div
                key={request.request_id}
                style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: 14,
                }}
              >
                <strong>{request.employee_email}</strong>
                <div style={{ color: "#64748b", marginTop: 4 }}>
                  {request.status} · {request.permissions.join(", ") || "No access granted"}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
