
import { useEffect } from "react";
import {
    X,
    ChevronLeft,
    ChevronRight,
    Calendar,
    Heart,
    Maximize2,
} from "lucide-react";

import SimilarPhotos from "./SimilarPhotos";

function PhotoViewer({
    photo,
    onClose,
    onPhotoClick,
    onPrevious,
    onNext,
}) {
    // Close viewer using Escape key and prevent background scrolling.
    useEffect(() => {
        if (!photo) return;

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                onClose?.();
            }

            if (event.key === "ArrowLeft") {
                onPrevious?.();
            }

            if (event.key === "ArrowRight") {
                onNext?.();
            }
        };

        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [photo, onClose, onPrevious, onNext]);

    if (!photo) return null;

    const formattedDate = photo.createdAt
        ? new Date(photo.createdAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "long",
              year: "numeric",
          })
        : null;

    return (
        <div
            className="fixed inset-0 z-[100] overflow-y-auto bg-black/95"
            role="dialog"
            aria-modal="true"
            aria-label="Photo viewer"
        >
            {/* Header */}
            <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-black/80 px-4 py-3 backdrop-blur-md sm:px-6">
                <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-white">
                        {photo.title || "Untitled Photo"}
                    </h2>

                    {formattedDate && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-400">
                            <Calendar size={13} />
                            {formattedDate}
                        </p>
                    )}
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close photo viewer"
                    className="ml-4 rounded-full p-2 text-gray-300 transition hover:bg-white/10 hover:text-white"
                >
                    <X size={23} />
                </button>
            </header>

            {/* Main Image Viewer */}
            <div className="relative flex min-h-[55vh] items-center justify-center px-3 py-6 sm:px-8">
                {/* Previous Button */}
                {onPrevious && (
                    <button
                        type="button"
                        onClick={onPrevious}
                        aria-label="Previous photo"
                        className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white transition hover:bg-black/90 sm:left-5 sm:p-3"
                    >
                        <ChevronLeft size={25} />
                    </button>
                )}

                <div className="flex w-full items-center justify-center">
                    <img
                        src={photo.imageUrl}
                        alt={photo.title || "Selected photo"}
                        className="max-h-[75vh] max-w-full rounded-lg object-contain shadow-2xl"
                    />
                </div>

                {/* Next Button */}
                {onNext && (
                    <button
                        type="button"
                        onClick={onNext}
                        aria-label="Next photo"
                        className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white transition hover:bg-black/90 sm:right-5 sm:p-3"
                    >
                        <ChevronRight size={25} />
                    </button>
                )}
            </div>

            {/* Photo Details */}
            <div className="mx-auto w-full max-w-6xl px-4 pb-4 sm:px-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 py-4">
                    <div className="flex flex-wrap items-center gap-3 text-sm text-gray-400">
                        {photo.album && (
                            <span className="rounded-full bg-white/10 px-3 py-1">
                                {photo.album}
                            </span>
                        )}

                        {Array.isArray(photo.tags) &&
                            photo.tags.map((tag, index) => (
                                <span
                                    key={`${tag}-${index}`}
                                    className="rounded-full bg-white/10 px-3 py-1"
                                >
                                    #{tag}
                                </span>
                            ))}
                    </div>

                    <div className="flex items-center gap-2 text-gray-400">
                        {photo.isFavorite && (
                            <span className="flex items-center gap-1 text-pink-400">
                                <Heart size={16} fill="currentColor" />
                                Favorite
                            </span>
                        )}

                        <Maximize2 size={16} />
                    </div>
                </div>

                {/* AI Caption */}
                {photo.aiCaption && (
                    <div className="py-5">
                        <h3 className="mb-2 text-sm font-semibold text-white">
                            AI Description
                        </h3>

                        <p className="text-sm leading-6 text-gray-400">
                            {photo.aiCaption}
                        </p>
                    </div>
                )}

                {/* Similar Photos */}
                <div className="pb-10 pt-5">
                    <SimilarPhotos
                        photoId={photo._id}
                        onPhotoClick={onPhotoClick}
                    />
                </div>
            </div>
        </div>
    );
}

export default PhotoViewer;
