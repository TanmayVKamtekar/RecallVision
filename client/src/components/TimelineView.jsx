import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clock3,
  History,
  Images,
} from "lucide-react";

import api from "../services/api";
import PhotoCard from "./PhotoCard";

const PAGE_SIZE = 60;

const getLocalStartOfDay = (date) => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const getStartOfWeek = (date) => {
  const result = getLocalStartOfDay(date);
  const day = result.getDay();

  // Monday is the first day of the week.
  const difference = day === 0 ? 6 : day - 1;

  result.setDate(result.getDate() - difference);
  return result;
};

const getPhotoDate = (photo) => {
  const date = new Date(
    photo.takenAt || photo.createdAt
  );

  return Number.isNaN(date.getTime()) ? null : date;
};

const getDateGroup = (photoDate, now) => {
  if (!photoDate) {
    return "unknown";
  }

  const today = getLocalStartOfDay(now);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (photoDate >= today && photoDate < tomorrow) {
    return "today";
  }

  if (photoDate >= yesterday && photoDate < today) {
    return "yesterday";
  }

  if (photoDate >= getStartOfWeek(now)) {
    return "thisWeek";
  }

  if (
    photoDate.getFullYear() === now.getFullYear() &&
    photoDate.getMonth() === now.getMonth()
  ) {
    return "thisMonth";
  }

  return "earlier";
};

const groupConfiguration = [
  {
    id: "today",
    title: "Today",
    description: "Memories from today",
  },
  {
    id: "yesterday",
    title: "Yesterday",
    description: "Memories from yesterday",
  },
  {
    id: "thisWeek",
    title: "This Week",
    description: "Your recent memories",
  },
  {
    id: "thisMonth",
    title: "This Month",
    description: "Memories from this month",
  },
  {
    id: "earlier",
    title: "Earlier",
    description: "Your older memories",
  },
  {
    id: "unknown",
    title: "Date Unavailable",
    description: "Photos without a valid date",
  },
];

export default function TimelineView() {
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadPhotos = useCallback(
    async (requestedPage = 1, append = false) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setBusy(true);
        setNotice("");
      }

      try {
        const response = await api.get("/photos", {
          params: {
            page: requestedPage,
            limit: PAGE_SIZE,
          },
        });

        const newPhotos = response.data.photos || [];

        setPhotos((current) => {
          if (!append) {
            return newPhotos;
          }

          const existingIds = new Set(
            current.map((photo) => photo._id)
          );

          return [
            ...current,
            ...newPhotos.filter(
              (photo) => !existingIds.has(photo._id)
            ),
          ];
        });

        setPage(response.data.page || requestedPage);
        setTotalPages(response.data.pages || 1);
      } catch (error) {
        console.error("Timeline loading failed:", error);

        setNotice(
          error.response?.data?.message ||
            "Could not load your photo timeline."
        );
      } finally {
        setBusy(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    loadPhotos(1, false);
  }, [loadPhotos]);

  const refreshTimeline = useCallback(() => {
    return loadPhotos(1, false);
  }, [loadPhotos]);

  const groupedPhotos = useMemo(() => {
    const now = new Date();

    const groups = Object.fromEntries(
      groupConfiguration.map((group) => [group.id, []])
    );

    const sortedPhotos = [...photos].sort((a, b) => {
      const dateA = getPhotoDate(a);
      const dateB = getPhotoDate(b);

      if (!dateA && !dateB) return 0;
      if (!dateA) return 1;
      if (!dateB) return -1;

      return dateB.getTime() - dateA.getTime();
    });

    sortedPhotos.forEach((photo) => {
      const date = getPhotoDate(photo);
      const groupId = getDateGroup(date, now);

      groups[groupId].push(photo);
    });

    return groupConfiguration
      .map((configuration) => ({
        ...configuration,
        photos: groups[configuration.id],
      }))
      .filter((group) => group.photos.length > 0);
  }, [photos]);

  const totalPhotos = photos.length;
  const hasMore = page < totalPages;

  return (
    <section>
      {/* TIMELINE HEADER */}
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-500">
            <Clock3 size={14} />
            MEMORY TIMELINE
          </div>

          <h2 className="text-2xl font-bold text-[var(--text-primary)]">
            Your memories over time
          </h2>

          <p className="mt-2 text-sm rv-muted">
            Explore your photographs in chronological order.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border rv-border bg-[var(--bg-card)] px-4 py-3">
          <Images size={19} className="text-indigo-500" />

          <div>
            <p className="text-lg font-bold text-[var(--text-primary)]">
              {busy ? "—" : totalPhotos}
            </p>

            <p className="text-xs rv-subtle">
              Photos loaded
            </p>
          </div>
        </div>
      </div>

      {/* STATUS MESSAGE */}
      {notice && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-500"
        >
          {notice}

          <button
            type="button"
            onClick={refreshTimeline}
            className="ml-3 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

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
      ) : photos.length === 0 ? (
        /* EMPTY STATE */
        <div className="rounded-3xl border border-dashed rv-border px-6 py-16 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-500">
            <CalendarDays size={25} />
          </div>

          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Your timeline is empty
          </h3>

          <p className="mt-2 text-sm rv-muted">
            Upload photographs to start building your memory timeline.
          </p>
        </div>
      ) : (
        <>
          {/* TIMELINE GROUPS */}
          <div className="space-y-10">
            {groupedPhotos.map((group) => (
              <section key={group.id}>
                {/* GROUP HEADING */}
                <div className="mb-5 flex items-start gap-4">
                  <div className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-500/10 text-indigo-500">
                    {group.id === "earlier" ? (
                      <History size={19} />
                    ) : (
                      <CalendarDays size={19} />
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[var(--text-primary)]">
                      {group.title}
                    </h3>

                    <p className="mt-1 text-xs rv-muted">
                      {group.description} · {group.photos.length}{" "}
                      {group.photos.length === 1 ? "photo" : "photos"}
                    </p>
                  </div>
                </div>

                {/* PHOTOS */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {group.photos.map((photo) => (
                    <div key={photo._id}>
                      <PhotoCard
                        photo={photo}
                        onChanged={refreshTimeline}
                      />

                      <p className="mt-2 flex items-center gap-1.5 px-1 text-xs rv-subtle">
                        <Clock3 size={12} />

                        {getPhotoDate(photo)
                          ? getPhotoDate(photo).toLocaleString(
                              "en-IN",
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              }
                            )
                          : "Date unavailable"}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          {/* LOAD OLDER PHOTOS */}
          {hasMore && (
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={() => loadPhotos(page + 1, true)}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 rounded-xl border rv-border bg-[var(--bg-card)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <History size={17} />

                {loadingMore
                  ? "Loading older memories..."
                  : "Load older memories"}
              </button>
            </div>
          )}

          {!hasMore && (
            <p className="mt-10 text-center text-xs rv-subtle">
              You've reached the end of your timeline.
            </p>
          )}
        </>
      )}
    </section>
  );
}