
import { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  ArrowLeft,
  RefreshCw,
  Images,
  Camera,
  Users,
  PawPrint,
  Utensils,
  Trees,
  Car,
  Building2,
  Laptop,
  AlertCircle,
} from "lucide-react";

import api from "../services/api";
import PhotoCard from "./PhotoCard";

const CATEGORY_ICONS = {
  people: Users,
  animals: PawPrint,
  food: Utensils,
  nature: Trees,
  vehicles: Car,
  architecture: Building2,
  electronics: Laptop,
};

export default function SmartAlbums() {
  const [albums, setAlbums] = useState([]);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [photos, setPhotos] = useState([]);

  const [loading, setLoading] = useState(true);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [backfillLoading, setBackfillLoading] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadAlbums = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/photos/smart-albums");

      setAlbums(response.data.smartAlbums || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not load Smart Albums."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAlbumPhotos = useCallback(async (slug) => {
    setPhotosLoading(true);
    setError("");
    setPhotos([]);

    try {
      const response = await api.get(
        `/photos/smart-albums/${encodeURIComponent(slug)}`,
        {
          params: { limit: 60 },
        }
      );

      setPhotos(response.data.photos || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not load photos in this Smart Album."
      );
    } finally {
      setPhotosLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlbums();
  }, [loadAlbums]);

  const openAlbum = (album) => {
    setSelectedAlbum(album);
    setNotice("");
    loadAlbumPhotos(album.slug);
  };

  const runBackfill = async () => {
    if (backfillLoading) return;

    setBackfillLoading(true);
    setNotice("");
    setError("");

    try {
      const response = await api.post(
        "/photos/smart-tags/backfill",
        { limit: 50 }
      );

      const result = response.data;

      setNotice(
        `${result.processed} photos tagged successfully. ` +
        `${result.remaining} eligible photos remaining.`
      );

      await loadAlbums();

      if (selectedAlbum) {
        await loadAlbumPhotos(selectedAlbum.slug);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not generate Smart Tags."
      );
    } finally {
      setBackfillLoading(false);
    }
  };

  const goBack = () => {
    setSelectedAlbum(null);
    setPhotos([]);
    setError("");
    setNotice("");
    loadAlbums();
  };

  if (loading) {
    return (
      <div className="py-16 text-center rv-muted">
        Loading Smart Albums...
      </div>
    );
  }

  return (
    <section className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-indigo-500">
            <Sparkles size={19} />
            <span className="text-xs font-semibold uppercase tracking-wider">
              AI-powered organization
            </span>
          </div>

          <h2 className="text-2xl font-bold text-[var(--text-primary)]">
            {selectedAlbum
              ? selectedAlbum.name
              : "Smart Albums"}
          </h2>

          <p className="mt-1 text-sm rv-muted">
            {selectedAlbum
              ? "Photos automatically grouped by their detected contents."
              : "Your photos are automatically organized using AI-generated tags."}
          </p>
        </div>

        <button
          type="button"
          onClick={runBackfill}
          disabled={backfillLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={backfillLoading ? "animate-spin" : ""}
          />
          {backfillLoading ? "Generating..." : "Generate missing tags"}
        </button>
      </div>

      {/* STATUS */}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500"
        >
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      {/* ALBUM DETAIL */}
      {selectedAlbum ? (
        <div>
          <button
            type="button"
            onClick={goBack}
            className="mb-5 inline-flex items-center gap-2 rounded-lg border rv-border px-3 py-2 text-sm rv-muted transition hover:bg-[var(--bg-hover)]"
          >
            <ArrowLeft size={16} />
            All Smart Albums
          </button>

          {photosLoading ? (
            <div className="py-16 text-center rv-muted">
              Loading photos...
            </div>
          ) : photos.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {photos.map((photo) => (
                <PhotoCard
                  key={photo._id}
                  photo={photo}
                  onChanged={() => loadAlbumPhotos(selectedAlbum.slug)}
                  selectable={false}
                  selected={false}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed rv-border px-6 py-16 text-center">
              <Images
                size={32}
                className="mx-auto mb-3 rv-subtle"
              />
              <h3 className="font-semibold text-[var(--text-primary)]">
                No photos in this album yet
              </h3>
              <p className="mt-2 text-sm rv-muted">
                Upload photos with AI metadata or generate missing tags.
              </p>
            </div>
          )}
        </div>
      ) : (
        /* SMART ALBUM GRID */
        <>
          {albums.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {albums.map((album) => {
                const Icon =
                  CATEGORY_ICONS[album.slug] || Camera;

                return (
                  <button
                    key={album.slug}
                    type="button"
                    onClick={() => openAlbum(album)}
                    className="group flex items-center gap-4 rounded-2xl border rv-border bg-[var(--bg-card)] p-5 text-left transition hover:-translate-y-0.5 hover:border-indigo-500/50 hover:shadow-lg"
                  >
                    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-500 transition group-hover:bg-indigo-500 group-hover:text-white">
                      <Icon size={25} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-[var(--text-primary)]">
                        {album.name}
                      </h3>

                      <p className="mt-1 text-sm rv-muted">
                        {album.count}{" "}
                        {album.count === 1 ? "photo" : "photos"}
                      </p>
                    </div>

                    <span className="text-xl rv-subtle transition group-hover:translate-x-1">
                      →
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed rv-border px-6 py-16 text-center">
              <Sparkles
                size={34}
                className="mx-auto mb-4 text-indigo-500"
              />

              <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                No Smart Albums yet
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm rv-muted">
                Smart Albums are created from AI-generated captions,
                detected objects and image attributes. Upload photos
                with AI metadata or generate tags for existing photos.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
