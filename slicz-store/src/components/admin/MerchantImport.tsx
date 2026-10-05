import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  FileUp,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/use-toast';
import * as api from '@/lib/stagingApi';
import type {
  DryRunResult,
  ImportBatch,
  ImportPreview,
  ImportRecordRow,
} from '@/lib/stagingApi';
import { formatDateTime } from '@/lib/format';

const FIELD_LABEL = (field: string) =>
  field.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const STATUS_CLASS: Record<string, string> = {
  imported: 'bg-primary/10 text-primary',
  needs_review: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  possible_duplicate: 'bg-accent/15 text-accent',
  rejected: 'bg-destructive/10 text-destructive',
  unclaimed: 'bg-secondary text-secondary-foreground',
  claimed: 'bg-secondary text-secondary-foreground',
};

const message = (err: unknown) =>
  err instanceof Error ? err.message : 'The request could not be completed.';

/**
 * Merchant import — every committed batch, record and decision comes from the
 * protected Saveers PHP/MySQL API. Only the file chosen on screen and the
 * mapping being edited live in memory while the screen is open.
 */
export const MerchantImport: React.FC<{ adminEmail: string }> = () => {
  const fileRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [dryRun, setDryRun] = useState<DryRunResult | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [licenseNote, setLicenseNote] = useState('');

  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [batchId, setBatchId] = useState<number | null>(null);
  const [records, setRecords] = useState<ImportRecordRow[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<Record<number, string>>({});

  const [busy, setBusy] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshBatches = useCallback(async () => {
    setLoadingBatches(true);
    try {
      const rows = await api.listBatches();
      setBatches(rows);
      setBatchId((current) => current ?? rows[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError(message(err));
    } finally {
      setLoadingBatches(false);
    }
  }, []);

  const refreshRecords = useCallback(async (id: number) => {
    try {
      setRecords(await api.listRecords(id));
      setSelected(new Set());
      setError(null);
    } catch (err) {
      setError(message(err));
    }
  }, []);

  useEffect(() => {
    refreshBatches();
  }, [refreshBatches]);

  useEffect(() => {
    if (batchId) refreshRecords(batchId);
  }, [batchId, refreshRecords]);

  const requiredMissing = useMemo(() => {
    if (!preview) return [];
    const mapped = new Set(Object.values(mapping).filter(Boolean));
    return preview.required_fields.filter((f) => !mapped.has(f));
  }, [preview, mapping]);

  const onFile = async (chosen: File) => {
    setBusy(true);
    setError(null);
    try {
      const result = await api.importPreview(chosen);
      setFile(chosen);
      setPreview(result);
      setMapping(result.suggested_mapping ?? {});
      setDryRun(null);
    } catch (err) {
      setFile(null);
      setPreview(null);
      setError(message(err));
      toast({ title: 'File not accepted', description: message(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const runDryRun = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const result = await api.importDryRun(file, mapping);
      setDryRun(result);
      toast({
        title: 'Dry run complete — nothing was saved',
        description: `${result.report.received ?? 0} records checked by the Saveers server.`,
      });
    } catch (err) {
      setDryRun(null);
      toast({ title: 'Dry run failed', description: message(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const result = await api.importCommit(file, mapping, sourceName, licenseNote);
      toast({
        title: 'Import staged for review',
        description: 'Records were saved for review only. Nothing is publicly visible.',
      });
      await refreshBatches();
      setBatchId(result.batch_id);
      await refreshRecords(result.batch_id);
      setDryRun(null);
    } catch (err) {
      toast({ title: 'Import not saved', description: message(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const approveOne = async (row: ImportRecordRow) => {
    setBusy(true);
    try {
      await api.approveRecord(row.id, notes[row.id] ?? '');
      toast({
        title: 'Unclaimed listing created',
        description: `${row.business_name} · no coupon, deal or price was created.`,
      });
      if (batchId) await refreshRecords(batchId);
      await refreshBatches();
    } catch (err) {
      toast({ title: 'Not approved', description: message(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const rejectOne = async (row: ImportRecordRow) => {
    const note = (notes[row.id] ?? '').trim();
    if (!note) {
      toast({ title: 'Record a reason before rejecting', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      await api.rejectRecord(row.id, note);
      toast({ title: 'Record rejected', description: row.business_name });
      if (batchId) await refreshRecords(batchId);
    } catch (err) {
      toast({ title: 'Not rejected', description: message(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const approveSelected = async () => {
    const ids = [...selected];
    if (!ids.length) {
      toast({ title: 'Select at least one record', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const result = await api.batchApprove(ids, 'Approved from the Saveers import screen.');
      toast({
        title: `${result.approved.length} listing(s) approved`,
        description: `${result.skipped.length} held for individual review. No coupon or deal was created.`,
      });
      if (batchId) await refreshRecords(batchId);
      await refreshBatches();
    } catch (err) {
      toast({ title: 'Batch not approved', description: message(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const headers = preview?.headers ?? [];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5">
        <p className="inline-flex items-center gap-2 font-display text-sm font-bold text-amber-700 dark:text-amber-400">
          <Database className="h-4 w-4" />
          Connected to the Saveers staging database
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Uploads, checks, approvals and rejections are all decided by the Saveers server. Upload
          only directory data you are licensed to use. Photographs, logos, reviews, menus,
          promotional copy and personal data are never imported, and approval creates only an
          unclaimed listing — never a coupon, deal, price or offer.
        </p>
      </div>

      {error && (
        <p className="flex items-start gap-2 rounded-2xl bg-destructive/10 px-5 py-4 text-sm text-destructive">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      {/* 1 — Upload */}
      <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
        <h3 className="font-display text-lg font-bold">1 · Upload a CSV directory export</h3>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          <Button className="rounded-xl" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileUp className="mr-2 h-4 w-4" />
            )}
            Choose CSV file
          </Button>
          {file && <span className="text-sm text-muted-foreground">{file.name}</span>}
        </div>
        {preview && preview.forbidden_columns.length > 0 && (
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            The server blocked these columns and they cannot be imported:{' '}
            <span className="font-semibold">{preview.forbidden_columns.join(', ')}</span>
          </p>
        )}
      </div>

      {/* 2 — Preview and map */}
      {preview && headers.length > 0 && (
        <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <h3 className="font-display text-lg font-bold">2 · Preview and map columns</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {preview.total_rows} rows found. The mapping below comes from the Saveers server.
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl ring-1 ring-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/70 text-left">
                <tr>
                  {headers.map((h) => (
                    <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.sample.map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    {headers.map((_, idx) => (
                      <td key={idx} className="max-w-[16rem] truncate px-3 py-2 text-muted-foreground">
                        {r[idx] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {headers.map((h) => {
              const blocked = preview.forbidden_columns.includes(h);
              return (
                <div key={h}>
                  <Label className="text-xs">{h}</Label>
                  <Select
                    value={mapping[h] || 'ignore'}
                    disabled={blocked}
                    onValueChange={(val) =>
                      setMapping((m) => ({ ...m, [h]: val === 'ignore' ? '' : val }))
                    }
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder={blocked ? 'Not importable' : 'Ignore'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ignore">Ignore this column</SelectItem>
                      {preview.allowed_fields.map((f) => (
                        <SelectItem key={f} value={f}>
                          {FIELD_LABEL(f)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            })}
          </div>

          {requiredMissing.length > 0 && (
            <p className="mt-4 text-sm text-muted-foreground">
              Still required: {requiredMissing.map(FIELD_LABEL).join(', ')}
            </p>
          )}

          <Button className="mt-5 rounded-xl" onClick={runDryRun} disabled={busy}>
            <Upload className="mr-2 h-4 w-4" />
            Run dry run (saves nothing)
          </Button>
        </div>
      )}

      {/* 3 — Dry-run report */}
      {dryRun && (
        <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <h3 className="font-display text-lg font-bold">3 · Dry-run report</h3>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Object.entries(dryRun.report).map(([label, value]) => (
              <div key={label} className="rounded-xl bg-muted px-4 py-3">
                <p className="font-display text-2xl font-extrabold">{value}</p>
                <p className="text-xs text-muted-foreground">{FIELD_LABEL(label)}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{dryRun.notice}</p>

          <div className="mt-5 space-y-2">
            {dryRun.records.slice(0, 50).map((r) => (
              <div key={r.source_line} className="rounded-xl bg-muted/50 p-3 text-sm ring-1 ring-border">
                <span className="font-semibold">
                  {String((r.data as Record<string, unknown>).name ?? '(no name)')}
                </span>{' '}
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[r.status] ?? 'bg-muted'}`}
                >
                  {FIELD_LABEL(r.status)}
                </span>{' '}
                <span className="text-xs text-muted-foreground">row {r.source_line}</span>
                {r.issues.map((i) => (
                  <p key={i} className="text-xs text-amber-700 dark:text-amber-400">
                    {i}
                  </p>
                ))}
                {r.duplicate_reasons.map((d) => (
                  <p key={d} className="inline-flex items-center gap-1 text-xs text-accent">
                    <Copy className="h-3 w-3" />
                    {d}
                  </p>
                ))}
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="source-name">Authorized source name</Label>
              <Input
                id="source-name"
                className="mt-1.5"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="source-license">How Saveers is authorized to use it</Label>
              <Input
                id="source-license"
                className="mt-1.5"
                value={licenseNote}
                onChange={(e) => setLicenseNote(e.target.value)}
              />
            </div>
          </div>
          <Button
            className="mt-4 rounded-xl"
            onClick={commit}
            disabled={busy || !sourceName.trim() || !licenseNote.trim()}
          >
            Stage this import for review
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            Staging records only. Nothing is published and no listing is created until you approve
            each record.
          </p>
        </div>
      )}

      {/* 4 — Batches and review */}
      <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold">
            4 · Import batches in the Saveers database ({batches.length})
          </h3>
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={refreshBatches}
            disabled={loadingBatches}
          >
            {loadingBatches ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
        </div>

        {batches.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No import batches exist in the Saveers database yet.
          </p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {batches.map((b) => (
              <button
                key={b.id}
                onClick={() => setBatchId(b.id)}
                className={`rounded-xl px-4 py-2 text-left text-xs ring-1 ring-border ${
                  batchId === b.id ? 'bg-primary/10 text-primary' : 'bg-muted'
                }`}
              >
                <span className="block font-semibold">{b.filename}</span>
                <span className="text-muted-foreground">
                  {b.total_received} rows · approved {b.total_approved} · published{' '}
                  {b.total_published} · {formatDateTime(b.created_at)}
                </span>
              </button>
            ))}
          </div>
        )}

        {batchId && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-display font-bold">Records ({records.length})</h4>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={() =>
                    setSelected(
                      new Set(records.filter((r) => r.status === 'imported').map((r) => r.id)),
                    )
                  }
                >
                  Select all valid
                </Button>
                <Button className="rounded-xl" onClick={approveSelected} disabled={busy}>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Approve selected ({selected.size})
                </Button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {records.map((r) => (
                <div key={r.id} className="rounded-xl bg-muted/50 p-4 ring-1 ring-border">
                  <div className="flex flex-wrap items-start gap-3">
                    <Checkbox
                      checked={selected.has(r.id)}
                      disabled={r.status === 'rejected' || !!r.merchant_id}
                      onCheckedChange={() => toggle(r.id)}
                      className="mt-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{r.business_name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[r.status] ?? 'bg-muted'}`}
                        >
                          {FIELD_LABEL(r.status)}
                        </span>
                        <span className="text-xs text-muted-foreground">row {r.source_line}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[r.street_address, r.city, r.state, r.zip].filter(Boolean).join(', ')}
                        {r.phone_e164 ? ` · ${r.phone_e164}` : ''}
                        {r.website_url ? ` · ${r.website_url}` : ''}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Category: {r.category_key ?? '—'} · Source: {r.source_name ?? '—'} · Image:{' '}
                        {r.image_source ?? 'generic Saveers placeholder'}
                      </p>
                      {r.issues && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{r.issues}</p>}
                      {r.duplicate_reasons && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-accent">
                          <Copy className="h-3 w-3" />
                          {r.duplicate_reasons}
                        </p>
                      )}
                      {r.review_note && (
                        <p className="mt-1 text-xs text-muted-foreground">Note: {r.review_note}</p>
                      )}

                      {!r.merchant_id && r.status !== 'rejected' && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Input
                            placeholder="Decision note (stored in the audit trail)"
                            value={notes[r.id] ?? ''}
                            onChange={(e) =>
                              setNotes((n) => ({ ...n, [r.id]: e.target.value }))
                            }
                            className="max-w-sm"
                          />
                          <Button
                            className="rounded-xl"
                            onClick={() => approveOne(r)}
                            disabled={busy}
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            Approve
                          </Button>
                          <Button
                            variant="outline"
                            className="rounded-xl"
                            onClick={() => rejectOne(r)}
                            disabled={busy}
                          >
                            <X className="mr-1.5 h-4 w-4" />
                            Reject
                          </Button>
                        </div>
                      )}
                      {r.merchant_id && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Unclaimed listing #{r.merchant_id} created — business information not yet
                          verified by the owner. No coupon or deal exists.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {records.length === 0 && (
                <p className="text-sm text-muted-foreground">This batch has no records.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MerchantImport;
