"use client";

import { useState } from "react";
import { Boxes, CheckCircle2, Clock, Plus } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { EnvironmentBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";

const HOST_READINESS_CHECKLIST = [
  { area: "Core user journey mapped", detail: "Signup, onboarding, core value completion, and conversion milestones instrumented.", pass: true },
  { area: "Authoritative server events", detail: "Business-critical conversions emitted from backend handlers rather than client guesses.", pass: true },
  { area: "Client-rendered view events", detail: "Result view and exposure events fired strictly after UI render.", pass: true },
  { area: "Privacy minimisation", detail: "No raw document content, emails, phone numbers, or prompt text in payloads.", pass: true },
  { area: "Environment isolation", detail: "Separate development, staging, and production ingestion keys.", pass: true },
];

export default function ProductsPage() {
  const { products, productId, setProductId, role, addProduct, setEnvironment } = useWorkspace();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);

  const canManage = role === "owner" || role === "admin";

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      setError("Only Workspace Owner or Admin can register a product.");
      return;
    }
    if (name.trim().length < 2 || !/^[a-z0-9-]+$/.test(slug.trim())) {
      setError("Provide a product name (2+ chars) and lowercase hyphenated slug.");
      return;
    }
    addProduct(name.trim(), slug.trim());
    setName("");
    setSlug("");
    setError(null);
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Products & environments"
        engineTag="Workspace Scope"
        description="Manage connected products, separate Development / Staging / Production environments, and verify instrumentation readiness."
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          {products.map((prod) => {
            const active = prod.id === productId;
            return (
              <section
                key={prod.id}
                className={`surface-card p-5 ${active ? "border-[#0269D7] ring-1 ring-[#0269D7]/20" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <Boxes size={17} className="text-[#0753BE]" />
                      <h2 className="text-base font-bold text-[#061125]">{prod.name}</h2>
                      <span className="font-mono text-xs text-[#667085]">{prod.slug}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#475467]">
                      {prod.hostType} · Owner: {prod.owner}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill
                      label={
                        prod.status === "connected"
                          ? "Connected"
                          : prod.status === "audit_pending"
                          ? "Verification Pending"
                          : "Sandbox"
                      }
                      tone={prod.status === "connected" ? "success" : prod.status === "audit_pending" ? "warning" : "info"}
                    />
                    {!active && (
                      <button
                        type="button"
                        onClick={() => setProductId(prod.id)}
                        className="rounded-lg border border-[#E4E7EC] px-3 py-1.5 text-xs font-semibold text-[#061125] hover:bg-[#F7F9FC]"
                      >
                        Switch to product
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {prod.environments.map((env) => (
                    <div key={env.id} className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <EnvironmentBadge kind={env.kind} />
                        <button
                          type="button"
                          onClick={() => {
                            setProductId(prod.id);
                            setEnvironment(env.kind);
                          }}
                          className="text-[11px] font-semibold text-[#0753BE] hover:underline"
                        >
                          Select
                        </button>
                      </div>
                      <p className="mt-2 font-mono text-[11px] text-[#344054]">
                        Late grace: {env.lateGraceHours}h
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#667085]">
                        Last event: {env.lastEventAt ? new Date(env.lastEventAt).toLocaleString() : "None yet"}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <div className="space-y-6">
          <section className="surface-card p-5">
            <h2 className="text-sm font-bold text-[#061125]">Register new host product</h2>
            <p className="mt-1 text-xs text-[#667085]">Automatically provisions isolated Dev, Staging, and Production environments.</p>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div>
                <label htmlFor="prod-name" className="block text-xs font-semibold text-[#344054]">
                  Product name
                </label>
                <input
                  id="prod-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Core SaaS Web"
                  className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs text-[#101828]"
                />
              </div>
              <div>
                <label htmlFor="prod-slug" className="block text-xs font-semibold text-[#344054]">
                  Machine slug
                </label>
                <input
                  id="prod-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="core-saas-web"
                  className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 font-mono text-xs text-[#101828]"
                />
              </div>
              {error && <p className="text-xs font-medium text-[#B42318]">{error}</p>}
              <button
                type="submit"
                disabled={!canManage}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus size={14} />
                {canManage ? "Create product" : `Disabled for ${role}`}
              </button>
            </form>
          </section>

          <section className="surface-card p-5">
            <h2 className="text-sm font-bold text-[#061125]">Integration readiness checklist</h2>
            <p className="mt-1 text-xs text-[#667085]">Recommended verification steps before enabling production traffic.</p>
            <ul className="mt-3 space-y-2.5">
              {HOST_READINESS_CHECKLIST.map((item) => (
                <li key={item.area} className="flex items-start gap-2.5 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  {item.pass ? (
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#15803D]" />
                  ) : (
                    <Clock size={15} className="mt-0.5 shrink-0 text-[#B54708]" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#061125]">{item.area}</p>
                    <p className="mt-0.5 text-[11px] leading-4 text-[#475467]">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </WorkspaceShell>
  );
}
