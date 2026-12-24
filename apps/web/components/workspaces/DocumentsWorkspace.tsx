"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Check, Download, Folder, Upload } from "lucide-react";
import {
  DEMO_DOCUMENT_RECORDS,
  type DemoDocumentRecord,
} from "@/lib/demo-data";
import { getModuleById } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import {
  useWorkspace,
  type InspectorRecord,
} from "@/components/shell/WorkspaceContext";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FilterToolbar } from "@/components/ui/FilterToolbar";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveControlledDoc {
  id: string;
  code: string;
  folder: string;
  title: string;
  version_label: string;
  original_filename: string | null;
  content_type: string | null;
  size_bytes: number | null;
  sha256_hex: string | null;
  approval_status: string;
  expiry_date: string | null;
  created_at: string;
}

const FOLDERS: readonly ("All" | DemoDocumentRecord["folder"])[] = [
  "All",
  "Technical Drawings",
  "Contracts",
  "Tender Dossiers",
  "SOPs",
];

function toDocumentInspector(doc: DemoDocumentRecord): InspectorRecord {
  return {
    id: doc.id,
    code: doc.code,
    title: doc.title,
    subtitle: `${doc.folder} · ${doc.revision}`,
    moduleId: "documents",
    status: doc.status,
    isDemo: true,
    sections: [
      {
        heading: "Controlled Record Metadata (Demo)",
        fields: [
          { label: "Document ID", value: doc.code, mono: true },
          { label: "Collection", value: doc.folder },
          { label: "Revision", value: doc.revision, mono: true },
          { label: "Updated", value: doc.updatedLabel, mono: true },
        ],
      },
    ],
  };
}

export function DocumentsWorkspace() {
  const mod = getModuleById("documents");
  const { viewState, setViewState, openInspector, inspectorRecord } = useWorkspace();

  const docsRes = useLiveResource<LiveControlledDoc[]>("documents");

  const [title, setTitle] = useState("");
  const [uploadFolder, setUploadFolder] = useState("Technical Drawings");
  const [versionLabel, setVersionLabel] = useState("v1.0");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [folder, setFolder] = useState<"All" | DemoDocumentRecord["folder"]>("All");
  const [query, setQuery] = useState("");

  const uploadDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrMsg("Select a PDF, PNG/JPG/WebP, DOCX/XLSX, CSV, or TXT file to upload.");
      return;
    }
    setUploading(true);
    setErrMsg(null);
    const fd = new FormData();
    fd.append("title", title);
    fd.append("folder", uploadFolder);
    fd.append("version_label", versionLabel);
    fd.append("file", selectedFile);

    const res = await osApiFetch("documents/upload", {
      method: "POST",
      body: fd,
    });
    setUploading(false);
    if (!res.ok) {
      const d = (await res.json().catch(() => null)) as { detail?: string } | null;
      setErrMsg(d?.detail || "Upload failed (verify file extension/size and documents.file.upload permission).");
      return;
    }
    setTitle("");
    setSelectedFile(null);
    await docsRes.reload();
  };

  const approveDoc = async (id: string) => {
    setErrMsg(null);
    const res = await osApiFetch(`documents/${id}/approve`, { method: "POST" });
    if (!res.ok) {
      setErrMsg("Approval failed (requires documents.file.approve permission).");
      return;
    }
    await docsRes.reload();
  };

  const filteredDemo = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_DOCUMENT_RECORDS.filter((doc) => {
      if (folder !== "All" && doc.folder !== folder) return false;
      if (!q) return true;
      return (
        doc.code.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q)
      );
    });
  }, [folder, query]);

  const demoColumns: readonly DataTableColumn<DemoDocumentRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Doc ID",
        sortable: true,
        sortValue: (r) => r.code,
        render: (r) => <span className="font-mono text-xs font-semibold text-adx-gold">{r.code}</span>,
      },
      {
        key: "title",
        header: "Title & Collection",
        sortable: true,
        sortValue: (r) => r.title,
        render: (r) => (
          <div>
            <p className="font-medium text-adx-primary">{r.title}</p>
            <p className="text-[11px] text-adx-secondary">{r.folder}</p>
          </div>
        ),
      },
      {
        key: "module",
        header: "Source",
        render: (r) => <ModuleBadge moduleId={r.ownerModule} minimal />,
      },
      {
        key: "revision",
        header: "Revision",
        render: (r) => <span className="font-mono text-xs text-adx-secondary">{r.revision}</span>,
      },
      {
        key: "status",
        header: "Status",
        align: "right",
        render: (r) => <StatusBadge status={r.status} />,
      },
    ],
    [],
  );

  const isLive = !docsRes.authRequired && docsRes.data !== null;

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: mod.color }}
          aria-hidden="true"
        />
        <ModuleBadge moduleId="documents" />
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-adx-primary sm:text-xl">
          Controlled Document Vault &amp; Shop Drawings
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          SHA-256 verified document repository for shop drawings, compliance dossiers, BOQs, site photos, and SOPs.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={docsRes.authRequired}
        error={docsRes.error}
        loading={docsRes.loading}
        onReload={() => void docsRes.reload()}
        moduleLabel="Document Vault"
      />

      {isLive ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form
            onSubmit={uploadDoc}
            className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              Upload Controlled File
            </p>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={2}
              placeholder="Document Title (e.g. Gate 2 Pylon Structural Drawing)"
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
              >
                <option value="Technical Drawings">Technical Drawings</option>
                <option value="Contracts">Contracts</option>
                <option value="Tender Dossiers">Tender Dossiers</option>
                <option value="SOPs">SOPs</option>
                <option value="Site Handover">Site Handover</option>
              </select>
              <input
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Rev e.g. v1.0"
                className="rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 font-mono text-xs text-adx-primary"
              />
            </div>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-adx-secondary file:mr-3 file:rounded-[2px] file:border file:border-adx-border file:bg-adx-muted file:px-2.5 file:py-1 file:font-mono file:text-[10px] file:uppercase file:text-adx-primary"
            />
            {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-black disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" /> {uploading ? "Uploading..." : "Store Controlled Revision"}
            </button>
          </form>

          <div className="lg:col-span-8">
            <div className="border-b border-adx-border px-5 py-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Vault Index ({(docsRes.data ?? []).length} controlled files)
              </p>
            </div>
            <div className="divide-y divide-adx-border">
              {(docsRes.data ?? []).map((doc) => (
                <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-adx-gold">
                      {doc.code} · {doc.folder} · {doc.version_label}
                    </p>
                    <p className="text-sm font-medium text-adx-primary">{doc.title}</p>
                    <p className="font-mono text-[10px] text-adx-secondary">
                      {doc.original_filename ?? "file"} · {doc.size_bytes ?? 0} bytes · SHA256{" "}
                      {doc.sha256_hex ? `${doc.sha256_hex.slice(0, 12)}…` : "-"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={doc.approval_status === "approved" ? "approved" : "draft"}
                      label={doc.approval_status}
                    />
                    {doc.approval_status !== "approved" && (
                      <button
                        type="button"
                        onClick={() => void approveDoc(doc.id)}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-[#16A34A]/50 px-2 py-1 font-mono text-[10px] uppercase text-[#4ADE80]"
                      >
                        <Check className="h-3 w-3" /> Approve
                      </button>
                    )}
                    <a
                      href={`/api/os/documents/${doc.id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-[2px] border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-primary hover:border-adx-gold"
                    >
                      <Download className="h-3 w-3" /> Download
                    </a>
                  </div>
                </div>
              ))}
              {(docsRes.data ?? []).length === 0 && (
                <p className="px-5 py-6 text-xs text-adx-secondary">No controlled documents uploaded yet.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <DemoNotice />
          <div className="flex flex-wrap items-center gap-1.5 border-b border-adx-border bg-adx-card px-4 py-2.5 sm:px-6">
            {FOLDERS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFolder(item)}
                className={`inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 font-mono text-[10px] uppercase ${
                  folder === item
                    ? "bg-adx-gold text-black font-semibold"
                    : "border border-adx-border text-adx-secondary hover:text-adx-primary"
                }`}
              >
                <Folder className="h-3 w-3" /> {item}
              </button>
            ))}
          </div>
          <FilterToolbar
            searchQuery={query}
            onSearchChange={setQuery}
            searchPlaceholder="Filter doc ID or title..."
          />
          <DataTable
            rows={filteredDemo}
            columns={demoColumns}
            getRowId={(r) => r.id}
            selectedRowId={inspectorRecord?.id ?? null}
            onRowClick={(r) => openInspector(toDocumentInspector(r))}
            viewState={viewState}
            onRecoverError={() => setViewState("demo")}
          />
        </>
      )}
    </div>
  );
}
