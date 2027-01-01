"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { AdminButton } from "@/components/ui/admin-input";
import { SkeletonList } from "@/components/shared/skeleton";
import {
  useProfileSyncMutation,
  useProfileSyncQuery,
  type ProfileSyncStatus,
} from "@/hooks/use-admin-data";
import { cn } from "@/lib/utils";

type Card = ProfileSyncStatus["cards"][number];

export default function ProfileSyncPage() {
  const { data, isLoading, isError, refetch } = useProfileSyncQuery();
  const sync = useProfileSyncMutation();
  const [showAll, setShowAll] = useState(false);

  if (isLoading) return <SkeletonList />;
  if (isError || !data) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">Your profile could not be loaded.</p>
        <AdminButton onClick={() => refetch()}>Retry</AdminButton>
      </div>
    );
  }

  const pending = data.cards.filter((c) => c.state !== "current");
  const shown = showAll ? data.cards : pending;
  const groups = [...new Set(shown.map((c) => c.group))];
  const confirm = (keys: string[]) => sync.mutate({ action: "confirm-cards", keys });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-text">Profile Sync</h1>
        <p className="text-sm text-text-secondary">
          Your site, CV and GitHub README update when you save. LinkedIn has to be pasted in by hand.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <GithubPanel
          github={data.github}
          busy={sync.isPending}
          onSync={() => sync.mutate({ action: "sync-github" })}
        />
        <div className="rounded-xl border border-border bg-bg-secondary p-4">
          <h2 className="font-display text-base font-semibold text-text">CV</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Built from this data. Changes appear within a minute.
          </p>
          <a
            href="/cv.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-sm text-accent hover:text-accent-hover"
          >
            Open CV <ExternalLink size={14} />
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-text">LinkedIn</h2>
          <p className="text-sm text-text-secondary">
            {pending.length === 0
              ? "Everything is up to date."
              : `${pending.length} ${pending.length === 1 ? "item" : "items"} to update. Copy each field, then mark it as updated.`}
          </p>
        </div>
        <div className="flex gap-2">
          <AdminButton variant="secondary" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show only changes" : "Show everything"}
          </AdminButton>
          {pending.length > 1 && (
            <AdminButton
              variant="secondary"
              disabled={sync.isPending}
              onClick={() => confirm(pending.map((c) => c.key))}
            >
              Mark all as updated
            </AdminButton>
          )}
        </div>
      </div>

      {groups.map((group) => (
        <section key={group} className="space-y-3">
          <h3 className="text-sm font-semibold text-text-secondary">{group}</h3>
          {shown
            .filter((c) => c.group === group)
            .map((card) => (
              <ProfileCard
                key={card.key}
                card={card}
                busy={sync.isPending}
                onConfirm={() => confirm([card.key])}
              />
            ))}
        </section>
      ))}
    </div>
  );
}

function GithubPanel({
  github,
  busy,
  onSync,
}: {
  github: ProfileSyncStatus["github"];
  busy: boolean;
  onSync: () => void;
}) {
  const failed = github.status === "failed";
  return (
    <div
      className={cn(
        "rounded-xl border bg-bg-secondary p-4",
        failed ? "border-red-500/50" : "border-border",
      )}
    >
      <h2 className="font-display text-base font-semibold text-text">GitHub README</h2>
      <p className="mt-1 text-sm text-text-secondary">
        {github.message ||
          (github.enabled
            ? "It will update the next time you save something."
            : "Off here. It runs on the live site once the GitHub token is set.")}
      </p>
      {github.syncedAt && (
        <p className="mt-1 text-xs text-text-tertiary">
          Last in sync {new Date(github.syncedAt).toLocaleString()}
        </p>
      )}
      {github.enabled && (
        <AdminButton variant="secondary" className="mt-3" disabled={busy} onClick={onSync}>
          {failed ? "Try again" : "Check now"}
        </AdminButton>
      )}
    </div>
  );
}

const STATE_LABELS: Record<Card["state"], string> = {
  new: "New",
  changed: "Changed",
  current: "Up to date",
  removed: "Remove from LinkedIn",
};

function ProfileCard({
  card,
  busy,
  onConfirm,
}: {
  card: Card;
  busy: boolean;
  onConfirm: () => void;
}) {
  const removedFields = card.changed.filter((l) => l.endsWith("(remove)"));
  return (
    <div className="rounded-xl border border-border bg-bg-secondary p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-text">{card.title}</p>
          <p
            className={cn(
              "text-xs",
              card.state === "current" ? "text-text-tertiary" : "text-accent-ink",
            )}
          >
            {STATE_LABELS[card.state]}
            {removedFields.length > 0 && `: ${removedFields.join(", ")}`}
          </p>
        </div>
        {card.state !== "current" && (
          <AdminButton variant="secondary" disabled={busy} onClick={onConfirm}>
            {card.state === "removed" ? "Mark as removed" : "Mark as updated"}
          </AdminButton>
        )}
      </div>
      {card.fields.length > 0 && (
        <dl className="mt-3 divide-y divide-border">
          {card.fields.map((f) => (
            <FieldRow
              key={f.label}
              field={f}
              highlight={card.state === "changed" && card.changed.includes(f.label)}
            />
          ))}
        </dl>
      )}
    </div>
  );
}

function FieldRow({ field, highlight }: { field: Card["fields"][number]; highlight: boolean }) {
  const [copied, setCopied] = useState(false);
  const tooLong = field.limit !== undefined && field.value.length > field.limit;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copying was blocked by the browser. Select the text instead.");
    }
  };

  return (
    <div className="flex items-start gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        {field.label !== field.value && (
          <dt className={cn("text-xs", highlight ? "text-accent-ink" : "text-text-tertiary")}>
            {field.label}
            {highlight && " (changed)"}
          </dt>
        )}
        <dd className="whitespace-pre-wrap break-words text-sm text-text">{field.value}</dd>
        {field.limit !== undefined && (
          <p className={cn("mt-1 text-xs", tooLong ? "text-red-500" : "text-text-tertiary")}>
            {field.value.length} / {field.limit} characters{tooLong && ", too long to paste"}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${field.label}`}
        className="shrink-0 rounded-md border border-border p-2 text-text-secondary transition-colors hover:bg-bg-tertiary hover:text-text"
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}
