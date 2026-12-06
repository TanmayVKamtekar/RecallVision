import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Trash2,
  Images,
  RotateCcw,
} from "lucide-react";

import api from "../services/api";
import PhotoCard from "./PhotoCard";

export default function TrashView() {
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(true);
  const [emptying, setEmptying] = useState(false);
  const [notice, setNotice] = useState("");
  const [total, setTotal] = useState(0);

  // ------------------------------------------
  // LOAD TRASHED PHOTOS
  // ------------------------------------------

  const loadTrash = useCallback(async () => {
    setBusy(true);
    setNotice("");

    try {
      const response = await api.get("/photos/trash", {
        params: {
          page: 1,
          limit: 60,
        },
      });

      setPhotos(response.data.photos || []);
      setTotal(response.data.total || 0);
    } catch (error) {
      console.error("Trash loading failed:", error);

      setNotice(
        error.response?.data?.message ||
          "Could not load Trash. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  // ------------------------------------------
  // EMPTY TRASH
  // ------------------------------------------

  const emptyTrash = async () => {
    if (emptying || photos.length === 0) return;

    const confirmed = window.confirm(
      `Permanently delete all ${total} photo(s) in Trash? This cannot be undone.`
    );

    if (!confirmed) return;

    setEmptying(true);
    setNotice("");

    try {
      const response = await api.delete("/photos/trash/empty");

      await loadTrash();

      setNotice(
        response.data.message || "Trash emptied successfully."
      );
    } catch (error) {
      console.error("Empty Trash failed:", error);

      setNotice(
        error.response?.data?.message ||
          "Could not empty Trash. Please try again."
      );
    } finally {
      setEmptying(false);
    }
  };

  // ------------------------------------------
  // RENDER
  // ------------------------------------------

  return (
    <section>
      {/* HEADER */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Trash2
              size={22}
              className="text-red-500"
            />

            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              Recently deleted
            </h2>
          </div>

          <p className="mt-1 text-sm rv-muted">
            Photos in Trash stay here until you restore or permanently delete them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadTrash}
            disabled={busy || emptying}
            className="inline-flex items-center gap-2 rounded-xl border rv-border px-4 py-2.5 text-sm rv-muted transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            type="button"
            onClick={emptyTrash}
            disabled={
              busy ||
              emptying ||
              photos.length === 0
            }
            className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={16} />

            {emptying ? "Emptying..." : "Empty Trash"}
          </button>
        </div>
      </div>

      {/* STATUS MESSAGE */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-5 rounded-xl border rv-border bg-[var(--bg-card)] px-4 py-3 text-sm rv-muted"
        >
          {notice}
        </div>
      )}

      {/* PHOTO COUNT */}
      <div className="mb-5 flex items-center justify-between">
        <p className="text-sm rv-muted">
          {busy
            ? "Loading Trash..."
            : `${total} photo${total === 1 ? "" : "s"} in Trash`}
        </p>
      </div>

      {/* LOADING */}
      {busy ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="aspect-[4/3] animate-pulse rounded-2xl bg-[var(--bg-card)]"
            />
          ))}
        </div>
      ) : photos.length > 0 ? (
        /* TRASH PHOTO GRID */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {photos.map((photo) => (
            <PhotoCard
              key={photo._id}
              photo={photo}
              onChanged={loadTrash}
              inTrash
            />
          ))}
        </div>
      ) : (
        /* EMPTY STATE */
        <div className="rounded-3xl border border-dashed rv-border px-6 py-16 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-500">
            <Images size={25} />
          </div>

          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Your Trash is empty
          </h3>

          <p className="mt-2 text-sm rv-muted">
            Photos you move to Trash will appear here. You can restore them whenever you need.
          </p>
        </div>
      )}

      {/* INFORMATION */}
      <div className="mt-8 flex items-start gap-3 rounded-2xl border rv-border bg-[var(--bg-card)] p-4">
        <RotateCcw
          size={18}
          className="mt-0.5 shrink-0 text-indigo-500"
        />

        <p className="text-xs leading-5 rv-muted">
          Restoring a photo returns it to your normal photo library.
          Permanently deleting a photo removes it from RecallVision
          and its Cloudinary storage.
        </p>
      </div>
    </section>
  );
}