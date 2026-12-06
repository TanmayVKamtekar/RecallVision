
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Copy,
  RefreshCw,
  Trash2,
  CalendarDays,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Images,
} from "lucide-react";

import api from "../services/api";

export default function DuplicatePhotos() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const loadDuplicates = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/photos/duplicates");

      const duplicateGroups =
  response.data?.duplicateGroups ??
  response.data?.duplicates ??
  [];

setGroups(
  duplicateGroups.map((group) => ({
    ...group,
    count: group.count ?? group.photos?.length ?? 0,
    hash: group.hash ?? group._id,
  }))
);

    } catch (err) {
      console.error("Duplicate loading error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load duplicate photos."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDuplicates();
  }, [loadDuplicates]);

  const duplicatePhotoCount = useMemo(
    () =>
      groups.reduce(
        (total, group) => total + Math.max(0, group.count - 1),
        0
      ),
    [groups]
  );

  const orderedGroups = useMemo(
    () =>
      groups.map((group) => ({
        ...group,
        photos: [...(group.photos || [])].sort(
          (a, b) =>
            new Date(a.createdAt || 0).getTime() -
            new Date(b.createdAt || 0).getTime()
        ),
      })),
    [groups]
  );

  const formatDate = (date) => {
    if (!date) return "Unknown date";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return "Unknown date";

    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsed);
  };

  const moveToTrash = async (photo) => {
    if (!photo?._id || deletingId) return;

    const confirmed = window.confirm(
      `Move "${photo.title || "Untitled photo"}" to Trash?\n\nYou can restore it later from the Trash section.`
    );

    if (!confirmed) return;

    setDeletingId(photo._id);
    setError("");
    setSuccess("");

    try {
      await api.delete(`/photos/${photo._id}`);

      setSuccess(
        `${photo.title || "Photo"} moved to Trash successfully.`
      );

      await loadDuplicates();
    } catch (err) {
      console.error("Duplicate deletion error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to move this photo to Trash."
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Copy size={22} className="text-indigo-500" />

            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              Duplicate Photos
            </h2>
          </div>

          <p className="mt-2 text-sm rv-muted">
            Find identical images and manage unnecessary copies.
          </p>
        </div>

        <button
          type="button"
          onClick={loadDuplicates}
          disabled={loading || Boolean(deletingId)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border rv-border px-4 py-2.5 text-sm rv-muted transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </section>

      {/* STATISTICS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border rv-border bg-[var(--bg-card)] p-5">
          <p className="text-sm rv-muted">Duplicate groups</p>
          <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
            {loading ? "—" : groups.length}
          </p>
        </div>

        <div className="rounded-2xl border rv-border bg-[var(--bg-card)] p-5">
          <p className="text-sm rv-muted">Extra duplicate copies</p>
          <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
            {loading ? "—" : duplicatePhotoCount}
          </p>
        </div>
      </section>

      {/* INFORMATION */}
      <div className="flex items-start gap-3 rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-4">
        <ShieldCheck
          size={20}
          className="mt-0.5 shrink-0 text-indigo-500"
        />

        <div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Your original photos are protected
          </p>

          <p className="mt-1 text-xs leading-5 rv-muted">
            The oldest upload is suggested as the original.
            Nothing is deleted automatically. You choose which
            copies to move to Trash.
          </p>
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-500"
        >
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {/* SUCCESS */}
      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-600"
        >
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      {/* LOADING */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border rv-border bg-[var(--bg-card)] py-20">
          <LoaderCircle
            size={32}
            className="animate-spin text-indigo-500"
          />
          <p className="mt-4 text-sm rv-muted">
            Checking your photo library...
          </p>
        </div>
      ) : groups.length === 0 ? (
        /* EMPTY STATE */
        <div className="rounded-3xl border border-dashed rv-border bg-[var(--bg-card)] px-6 py-16 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-500">
            <CheckCircle2 size={30} />
          </div>

          <h3 className="mt-5 text-lg font-semibold text-[var(--text-primary)]">
            No duplicate photos found
          </h3>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 rv-muted">
            Your active library currently has no exact duplicate files.
          </p>
        </div>
      ) : (
        /* DUPLICATE GROUPS */
        <section className="space-y-6">
          {orderedGroups.map((group, index) => {
            const original = group.photos[0];

            return (
              <article
                key={group.hash}
                className="overflow-hidden rounded-2xl border rv-border bg-[var(--bg-card)]"
              >
                {/* GROUP HEADER */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b rv-border p-4 sm:px-5">
                  <div>
                    <h3 className="font-semibold text-[var(--text-primary)]">
                      Duplicate group {index + 1}
                    </h3>

                    <p className="mt-1 text-xs rv-muted">
                      {group.count} identical files ·{" "}
                      {original?.album || "Uncategorized"}
                    </p>
                  </div>

                  <span className="rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-600">
                    {group.count - 1} extra copies
                  </span>
                </div>

                {/* PHOTO GRID */}
                <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
                  {group.photos.map((photo) => {
                    const isOriginal = photo._id === original?._id;
                    const isDeleting = deletingId === photo._id;

                    return (
                      <div
                        key={photo._id}
                        className="overflow-hidden rounded-xl border rv-border"
                      >
                        {/* IMAGE */}
                        <div className="relative aspect-[4/3] bg-[var(--bg-hover)]">
                          <img
                            src={photo.imageUrl}
                            alt={photo.title || "Duplicate photo"}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />

                          <span
                            className={`absolute left-3 top-3 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white ${
                              isOriginal
                                ? "bg-emerald-500"
                                : "bg-amber-500"
                            }`}
                          >
                            {isOriginal
                              ? "Suggested original"
                              : "Duplicate copy"}
                          </span>
                        </div>

                        {/* DETAILS */}
                        <div className="space-y-3 p-4">
                          <div>
                            <h4 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {photo.title || "Untitled photo"}
                            </h4>

                            <p className="mt-1 truncate text-xs rv-muted">
                              Album: {photo.album || "Uncategorized"}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 text-xs rv-subtle">
                            <CalendarDays size={14} />
                            {formatDate(photo.createdAt)}
                          </div>

                          <div className="border-t rv-border pt-3">
                            {isOriginal ? (
                              <p className="flex items-center gap-2 text-xs font-medium text-emerald-600">
                                <ShieldCheck size={15} />
                                Recommended to keep
                              </p>
                            ) : (
                              <button
                                type="button"
                                onClick={() => moveToTrash(photo)}
                                disabled={Boolean(deletingId)}
                                className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-500 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isDeleting ? (
                                  <LoaderCircle
                                    size={16}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Trash2 size={16} />
                                )}

                                {isDeleting
                                  ? "Moving..."
                                  : "Move to Trash"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
