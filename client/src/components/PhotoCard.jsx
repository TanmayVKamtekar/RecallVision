
import { useEffect, useState } from "react";
import {
  CalendarDays,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Clock3,
  Heart,
  ZoomIn,
} from "lucide-react";

import PhotoViewer from "./PhotoViewer";
import api from "../services/api";

export default function PhotoCard({
  photo,
  onChanged,
  selectable = false,
  selected = false,
  onSelect,
}) {
  // ------------------------------------------
  // COMPONENT STATE
  // ------------------------------------------

  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  const [viewerPhoto, setViewerPhoto] = useState(null);

  const [isFavorite, setIsFavorite] = useState(
    Boolean(photo.isFavorite)
  );

  const [title, setTitle] = useState(photo.title || "");

  const [album, setAlbum] = useState(
    photo.album || "Uncategorized"
  );

  const [tags, setTags] = useState(
    Array.isArray(photo.tags) ? photo.tags.join(", ") : ""
  );

  // ------------------------------------------
  // SYNC PHOTO DATA
  // ------------------------------------------

  useEffect(() => {
    setTitle(photo.title || "");
    setAlbum(photo.album || "Uncategorized");

    setTags(
      Array.isArray(photo.tags) ? photo.tags.join(", ") : ""
    );

    setIsFavorite(Boolean(photo.isFavorite));
  }, [photo]);

  // ------------------------------------------
  // PHOTO VIEWER
  // ------------------------------------------

  const openViewer = (selectedPhoto = photo) => {
    setViewerPhoto(selectedPhoto);
  };

  const closeViewer = () => {
    setViewerPhoto(null);
  };

  // ------------------------------------------
  // MOVE PHOTO TO TRASH
  // ------------------------------------------

  const remove = async () => {
    if (busy) return;

    const confirmed = window.confirm(
      `Move "${photo.title || "this photo"}" to Trash?`
    );

    if (!confirmed) return;

    setBusy(true);
    setMenu(false);

    try {
      await api.delete(`/photos/${photo._id}`);

      if (typeof onChanged === "function") {
        await onChanged();
      }
    } catch (error) {
      console.error("Photo deletion failed:", error);

      window.alert(
        error.response?.data?.message ||
          "Could not move photo to Trash. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------------------
  // TOGGLE FAVORITE
  // ------------------------------------------

  const toggleFavorite = async () => {
    if (favoriteBusy) return;

    const nextValue = !isFavorite;

    setFavoriteBusy(true);

    try {
      await api.patch(`/photos/${photo._id}/favorite`, {
        isFavorite: nextValue,
      });

      setIsFavorite(nextValue);

      if (typeof onChanged === "function") {
        await onChanged();
      }
    } catch (error) {
      console.error("Favorite update failed:", error);

      window.alert(
        error.response?.data?.message ||
          "Could not update favorite status."
      );
    } finally {
      setFavoriteBusy(false);
    }
  };

  // ------------------------------------------
  // SAVE PHOTO DETAILS
  // ------------------------------------------

  const save = async (event) => {
    event.preventDefault();

    if (!title.trim() || busy) return;

    setBusy(true);

    try {
      await api.patch(`/photos/${photo._id}`, {
        title: title.trim(),
        album: album.trim() || "Uncategorized",
        tags: tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      });

      setEditing(false);

      if (typeof onChanged === "function") {
        await onChanged();
      }
    } catch (error) {
      console.error("Photo update failed:", error);

      window.alert(
        error.response?.data?.message ||
          "Could not update photo."
      );
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------------------
  // CLOSE EDITOR
  // ------------------------------------------

  const closeEditor = () => {
    if (busy) return;

    setEditing(false);

    setTitle(photo.title || "");
    setAlbum(photo.album || "Uncategorized");

    setTags(
      Array.isArray(photo.tags) ? photo.tags.join(", ") : ""
    );
  };

  // ------------------------------------------
  // AI METADATA
  // ------------------------------------------

  const detectedObjects = Array.isArray(photo.detectedObjects)
    ? photo.detectedObjects
    : [];

  const detectedColors = [
    ...new Set(
      detectedObjects.flatMap((object) =>
        Array.isArray(object.colors)
          ? object.colors.filter(
              (color) =>
                typeof color === "string" &&
                color.trim() &&
                color.toLowerCase() !== "unknown"
            )
          : []
      )
    ),
  ];

  const aiCompleted = photo.aiProcessingStatus === "completed";
  const aiFailed = photo.aiProcessingStatus === "failed";

  const aiProcessing = ["pending", "processing"].includes(
    photo.aiProcessingStatus
  );

  const hasAiData =
    Boolean(photo.aiCaption) ||
    detectedObjects.length > 0 ||
    detectedColors.length > 0;

  // ------------------------------------------
  // RENDER
  // ------------------------------------------

  return (
    <>
      {/* =====================================
          PHOTO CARD
      ===================================== */}

      <article className="group overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] transition hover:-translate-y-1 hover:shadow-xl">

        {/* IMAGE */}
        <div className="relative aspect-[4/3] overflow-hidden bg-[var(--bg-hover)]">

          <img
            src={photo.imageUrl}
            alt={photo.title || "Photograph"}
            loading="lazy"
            onClick={() => openViewer(photo)}
            className="h-full w-full cursor-zoom-in object-cover transition duration-500 group-hover:scale-105"
          />

          {/* HOVER ZOOM INDICATOR */}
          <button
            type="button"
            onClick={() => openViewer(photo)}
            aria-label="View full-screen image"
            title="View full-screen"
            className="absolute bottom-3 right-3 rounded-full bg-black/65 p-2 text-white opacity-0 backdrop-blur transition hover:bg-black/85 group-hover:opacity-100"
          >
            <ZoomIn size={18} />
          </button>

          {/* SELECTION */}
          {selectable && (
            <label
              className="absolute left-3 top-3 z-10 flex cursor-pointer items-center gap-2 rounded-lg bg-black/70 px-3 py-2 text-sm text-white backdrop-blur"
              onClick={(event) => event.stopPropagation()}
            >
              <input
                type="checkbox"
                checked={selected}
                onChange={() => onSelect?.(photo._id)}
                aria-label={`Select ${photo.title || "photo"}`}
                className="h-4 w-4 accent-indigo-500"
              />
              Select
            </label>
          )}

          {/* FAVORITE BUTTON */}
          <button
            type="button"
            onClick={toggleFavorite}
            disabled={favoriteBusy}
            aria-label={
              isFavorite
                ? "Remove from favorites"
                : "Add to favorites"
            }
            title={
              isFavorite
                ? "Remove from favorites"
                : "Add to favorites"
            }
            className={`absolute ${
              selectable ? "left-[104px]" : "left-3"
            } top-3 z-10 rounded-full bg-black/65 p-2 text-white backdrop-blur transition hover:bg-black/85 disabled:opacity-50`}
          >
            <Heart
              size={18}
              className={
                isFavorite
                  ? "fill-red-500 text-red-500"
                  : "text-white"
              }
            />
          </button>

          {/* OPTIONS MENU */}
          <div className="absolute right-3 top-3">
            <button
              type="button"
              onClick={() => setMenu((current) => !current)}
              aria-label="Photo options"
              aria-expanded={menu}
              disabled={busy}
              className="rounded-full bg-black/65 p-2 text-white backdrop-blur transition hover:bg-black/85 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MoreHorizontal size={18} />
            </button>

            {menu && (
              <div className="absolute right-0 z-20 mt-2 w-40 overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-modal)] p-1 text-[var(--text-primary)] shadow-xl">

                <button
                  type="button"
                  onClick={() => {
                    setEditing(true);
                    setMenu(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-[var(--bg-hover)]"
                >
                  <Pencil size={15} />
                  Edit details
                </button>

                <button
                  type="button"
                  onClick={remove}
                  disabled={busy}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-500 transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 size={15} />
                  {busy ? "Moving..." : "Move to Trash"}
                </button>
              </div>
            )}
          </div>

          {/* AI STATUS BADGE */}
          {aiCompleted && (
            <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1.5 text-[10px] font-medium text-emerald-400 backdrop-blur">
              <Sparkles size={12} />
              AI analyzed
            </span>
          )}
        </div>

        {/* PHOTO DETAILS */}
        <div className="p-4">

          <h3 className="truncate font-semibold text-[var(--text-primary)]">
            {photo.title || "Untitled photo"}
          </h3>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">

            <span className="rounded-full bg-indigo-500/10 px-2 py-1 text-indigo-500">
              {photo.album || "Uncategorized"}
            </span>

            <span className="flex items-center gap-1">
              <CalendarDays size={12} />
              {photo.createdAt
                ? new Date(photo.createdAt).toLocaleDateString("en-IN")
                : "Date unavailable"}
            </span>
          </div>

          {/* TAGS */}
          {Array.isArray(photo.tags) && photo.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {photo.tags.map((tag, index) => (
                <span
                  key={`${tag}-${index}`}
                  className="rounded-md bg-[var(--bg-hover)] px-2 py-1 text-xs text-[var(--text-secondary)]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* AI ANALYSIS */}
          {hasAiData && (
            <div className="mt-4 rounded-xl border border-indigo-500/15 bg-indigo-500/[0.05] p-3">

              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-500">
                  <Sparkles size={14} />
                  AI Description
                </span>

                {aiCompleted && (
                  <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-500">
                    <CheckCircle2 size={12} />
                    Analyzed
                  </span>
                )}
              </div>

              {photo.aiCaption && (
                <p className="text-xs leading-5 text-[var(--text-secondary)]">
                  {photo.aiCaption}
                </p>
              )}

              {/* DETECTED OBJECTS */}
              {detectedObjects.length > 0 && (
                <div className="mt-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Detected objects
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {detectedObjects.map((object, index) => (
                      <span
                        key={`${object.label || "object"}-${index}`}
                        className="rounded-md bg-[var(--bg-hover)] px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                      >
                        {object.label || "Object"}

                        {Number.isFinite(object.confidence) &&
                          ` ${Math.round(object.confidence * 100)}%`}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* DETECTED COLOURS */}
              {detectedColors.length > 0 && (
                <div className="mt-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Detected colours
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {detectedColors.map((color) => (
                      <span
                        key={color}
                        className="rounded-full border border-[var(--border-color)] px-2.5 py-1 text-[11px] capitalize text-[var(--text-secondary)]"
                      >
                        {color}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* AI PROCESSING STATUS */}
          {!hasAiData && aiFailed && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-500">
              <AlertCircle size={14} />
              AI analysis failed
            </div>
          )}

          {!hasAiData && aiProcessing && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-600">
              <Clock3 size={14} />
              AI analysis processing
            </div>
          )}

          {!hasAiData &&
            !aiFailed &&
            !aiProcessing &&
            !aiCompleted && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                <Clock3 size={14} />
                Awaiting AI analysis
              </div>
            )}
        </div>
      </article>

      {/* =====================================
          SEPARATE PHOTO VIEWER COMPONENT
      ===================================== */}

      <PhotoViewer
        photo={viewerPhoto}
        onClose={closeViewer}
        onPhotoClick={openViewer}
      />

      {/* =====================================
          EDIT PHOTO MODAL
      ===================================== */}

      {editing && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeEditor();
            }
          }}
        >
          <form
            onSubmit={save}
            className="my-auto w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-modal)] p-6 text-[var(--text-primary)] shadow-2xl"
          >

            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                Edit photo details
              </h3>

              <button
                type="button"
                onClick={closeEditor}
                disabled={busy}
                aria-label="Close editor"
                className="rounded-lg p-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            {/* TITLE */}
            <label className="mb-4 block text-sm text-[var(--text-secondary)]">
              Title

              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={150}
                disabled={busy}
                className="mt-2 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] p-3 text-[var(--text-primary)] outline-none transition focus:border-indigo-400"
              />
            </label>

            {/* ALBUM */}
            <label className="mb-4 block text-sm text-[var(--text-secondary)]">
              Album

              <input
                value={album}
                onChange={(event) => setAlbum(event.target.value)}
                maxLength={100}
                disabled={busy}
                className="mt-2 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] p-3 text-[var(--text-primary)] outline-none transition focus:border-indigo-400"
              />
            </label>

            {/* TAGS */}
            <label className="mb-5 block text-sm text-[var(--text-secondary)]">
              Tags

              <input
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                disabled={busy}
                placeholder="friends, travel, college"
                className="mt-2 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] p-3 text-[var(--text-primary)] outline-none transition focus:border-indigo-400"
              />
            </label>

            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="w-full rounded-lg bg-indigo-500 p-3 font-semibold text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save changes"}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
