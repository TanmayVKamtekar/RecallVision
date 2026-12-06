
import { useCallback, useEffect, useState } from "react";
import {
    Image,
    RefreshCw,
    SearchX,
    AlertCircle,
    Trash2,
    Loader2,
} from "lucide-react";
import api from "../services/api";

const MAX_SIMILAR_PHOTOS = 12;

function SimilarPhotos({ photoId, onPhotoClick }) {
    const [photos, setPhotos] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [deletingId, setDeletingId] = useState(null);
    const [actionMessage, setActionMessage] = useState("");

    const fetchSimilarPhotos = useCallback(async () => {
        if (!photoId) {
            setPhotos([]);
            return;
        }

        try {
            setLoading(true);
            setError("");
            setActionMessage("");

            const response = await api.get(`/photos/${photoId}/similar`);
            const similarPhotos = response.data?.photos;

            setPhotos(
                Array.isArray(similarPhotos)
                    ? similarPhotos.slice(0, MAX_SIMILAR_PHOTOS)
                    : []
            );
        } catch (err) {
            console.error("Failed to fetch similar photos:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load similar photos. Please try again."
            );

            setPhotos([]);
        } finally {
            setLoading(false);
        }
    }, [photoId]);

    useEffect(() => {
        fetchSimilarPhotos();
    }, [fetchSimilarPhotos]);

    // Move a similar photo to Trash.
    const handleDelete = async (event, photo) => {
        event.stopPropagation();

        const confirmed = window.confirm(
            `Move "${photo.title || "this photo"}" to Trash?`
        );

        if (!confirmed) return;

        try {
            setDeletingId(photo._id);
            setActionMessage("");

            await api.patch(`/photos/${photo._id}/trash`, {
                action: "trash",
            });

            // Remove it immediately from the Similar Photos grid.
            setPhotos((currentPhotos) =>
                currentPhotos.filter(
                    (item) => item._id !== photo._id
                )
            );

            setActionMessage("Photo moved to Trash successfully.");
        } catch (err) {
            console.error("Failed to delete similar photo:", err);

            setActionMessage(
                err.response?.data?.message ||
                "Could not move this photo to Trash."
            );
        } finally {
            setDeletingId(null);
        }
    };

    if (!photoId) return null;

    return (
        <section className="mt-8 w-full">
            {/* Header */}
            <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                    <h3 className="flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-white">
                        <Image size={20} />
                        Similar Photos
                    </h3>

                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        Discover visually similar images from your collection.
                    </p>
                </div>

                {!loading && (
                    <button
                        type="button"
                        onClick={fetchSimilarPhotos}
                        aria-label="Refresh similar photos"
                        className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                        <RefreshCw size={17} />
                    </button>
                )}
            </div>

            {/* Action message */}
            {actionMessage && (
                <p
                    role="status"
                    className="mb-4 text-sm text-gray-600 dark:text-gray-300"
                >
                    {actionMessage}
                </p>
            )}

            {/* Loading */}
            {loading && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, index) => (
                        <div
                            key={index}
                            className="aspect-square animate-pulse rounded-xl bg-gray-200 dark:bg-gray-800"
                        />
                    ))}
                </div>
            )}

            {/* Error */}
            {!loading && error && (
                <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 px-4 py-8 text-center dark:border-red-900/50 dark:bg-red-950/20">
                    <AlertCircle size={28} className="mb-3 text-red-500" />

                    <p className="text-sm text-red-700 dark:text-red-300">
                        {error}
                    </p>

                    <button
                        type="button"
                        onClick={fetchSimilarPhotos}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                    >
                        <RefreshCw size={15} />
                        Try Again
                    </button>
                </div>
            )}

            {/* Empty State */}
            {!loading && !error && photos.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-4 py-10 text-center dark:border-gray-700">
                    <SearchX size={34} className="mb-3 text-gray-400" />

                    <h4 className="font-medium text-gray-800 dark:text-gray-200">
                        No similar photos found
                    </h4>

                    <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">
                        Upload and process more photos to discover similar images.
                    </p>
                </div>
            )}

            {/* Similar Photos Grid */}
            {!loading && !error && photos.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {photos.map((photo) => {
                        const similarity = Number(photo.similarity);
                        const isDeleting = deletingId === photo._id;

                        return (
                            <div
                                key={photo._id}
                                className="group relative overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800"
                            >
                                <button
                                    type="button"
                                    onClick={() => onPhotoClick?.(photo)}
                                    disabled={!onPhotoClick || isDeleting}
                                    className="block w-full text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    title={photo.title || "Similar photo"}
                                >
                                    <div className="aspect-square overflow-hidden">
                                        <img
                                            src={photo.imageUrl}
                                            alt={photo.title || "Similar photo"}
                                            loading="lazy"
                                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                            onError={(event) => {
                                                event.currentTarget.style.visibility = "hidden";
                                            }}
                                        />
                                    </div>

                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-8">
                                        <p className="truncate text-sm font-medium text-white">
                                            {photo.title || "Untitled"}
                                        </p>
                                    </div>
                                </button>

                                {/* Similarity Score */}
                                {Number.isFinite(similarity) && (
                                    <div className="absolute left-2 top-2 rounded-md bg-black/70 px-2 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                                        {similarity.toFixed(1)}% match
                                    </div>
                                )}

                                {/* Delete Button */}
                                <button
                                    type="button"
                                    onClick={(event) => handleDelete(event, photo)}
                                    disabled={isDeleting}
                                    aria-label={`Move ${photo.title || "photo"} to Trash`}
                                    title="Move to Trash"
                                    className="absolute right-2 top-2 z-10 rounded-lg bg-red-600/90 p-2 text-white opacity-100 shadow-md transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                                >
                                    {isDeleting ? (
                                        <Loader2 size={16} className="animate-spin" />
                                    ) : (
                                        <Trash2 size={16} />
                                    )}
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

export default SimilarPhotos;
