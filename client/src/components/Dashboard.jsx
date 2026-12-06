
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Images,
  LogOut,
  Plus,
  Search,
  SlidersHorizontal,
  UserRound,
  Trash2,
  CheckSquare,
  Square,
  LayoutDashboard,
  FolderOpen,
  Heart,
  Clock3,
  Trash,
  Menu,
  X,
  ImagePlus,
  ChevronRight,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Copy,
} from "lucide-react";

import TimelineView from "./TimelineView";
import TrashView from "./Trashview";
import DuplicatePhotos from "./DuplicatePhotos";
import SmartAlbums from "./SmartAlbums";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

import ThemeToggle from "./ThemeToggle";
import UploadPanel from "./UploadPanel";
import PhotoCard from "./PhotoCard";
import Profile from "./Profile";

const navigationItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, enabled: true },
  { id: "photos", label: "All Photos", icon: Images, enabled: true },
  { id: "albums", label: "Albums", icon: FolderOpen, enabled: true },
  { id: "favorites", label: "Favorites", icon: Heart, enabled: true },
  { id: "timeline", label: "Timeline", icon: Clock3, enabled: true },
  { id: "duplicates", label: "Duplicate Photos", icon: Copy, enabled: true },
  { id: "trash", label: "Trash", icon: Trash, enabled: true },
  {
    id: "smart-albums",
    label: "Smart Albums",
    icon: Sparkles,
    enabled: true,
  },
];

export default function Dashboard() {
  const { user, logout } = useAuth();

  const [photos, setPhotos] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [totalPhotos, setTotalPhotos] = useState(0);

  const [search, setSearch] = useState("");
  const [album, setAlbum] = useState("");

  // AI natural-language search
  const [aiQuery, setAiQuery] = useState("");
  const [aiResults, setAiResults] = useState([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSearched, setAiSearched] = useState(false);
  const [aiNotice, setAiNotice] = useState("");

  const [showUpload, setShowUpload] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");

  const [activeView, setActiveView] = useState("gallery");
  const [activeNav, setActiveNav] = useState("overview");

  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [albumDeleteBusy, setAlbumDeleteBusy] = useState(false);

  // ------------------------------------------
  // LOAD PHOTOS AND ALBUMS
  // ------------------------------------------

  const loadPhotos = useCallback(async () => {
    setBusy(true);
    setNotice("");

    try {
      const photoRequest =
        activeNav === "favorites"
          ? api.get("/photos/favorites", {
              params: { limit: 60 },
            })
          : api.get("/photos", {
              params: {
                search: search.trim(),
                album,
                limit: 60,
              },
            });

      const [photoResponse, albumResponse] = await Promise.all([
        photoRequest,
        api.get("/photos/albums"),
      ]);

      const loadedPhotos = photoResponse.data.photos || [];

      setPhotos(loadedPhotos);
      setAlbums(albumResponse.data.albums || []);

      setTotalPhotos(
        Number(photoResponse.data.total ?? loadedPhotos.length)
      );
    } catch (error) {
      console.error("Photo loading failed:", error);

      setNotice(
        error.response?.data?.message ||
          "Could not load your photo library."
      );
    } finally {
      setBusy(false);
    }
  }, [search, album, activeNav]);

  // ------------------------------------------
  // AUTOMATIC DATA LOADING
  // ------------------------------------------

  useEffect(() => {
    if (
      activeView !== "gallery" ||
      ["timeline", "trash", "duplicates", "smart-albums"].includes(activeNav)
    ) {
      return undefined;
    }

    const timer = setTimeout(loadPhotos, 300);

    return () => clearTimeout(timer);
  }, [loadPhotos, activeView, activeNav]);

  useEffect(() => {
    setSelectedIds([]);
  }, [search, album]);

  // ------------------------------------------
  // AI STATISTICS
  // ------------------------------------------

  const aiStats = useMemo(() => {
    const analyzed = photos.filter(
      (photo) => photo.aiProcessingStatus === "completed"
    ).length;

    const failed = photos.filter(
      (photo) => photo.aiProcessingStatus === "failed"
    ).length;

    const processing = photos.filter(
      (photo) =>
        ["pending", "processing"].includes(photo.aiProcessingStatus)
    ).length;

    const notProcessed = photos.filter(
      (photo) =>
        !photo.aiProcessingStatus ||
        photo.aiProcessingStatus === "not_started"
    ).length;

    return {
      analyzed,
      failed,
      processing,
      notProcessed,
      needsAttention: failed + notProcessed,
    };
  }, [photos]);

  // ------------------------------------------
  // NAVIGATION
  // ------------------------------------------

  const navigateTo = (item) => {
    if (!item.enabled) return;

    setShowMobileMenu(false);
    setNotice("");
    clearAiSearch();

    setActiveView("gallery");
    setActiveNav(item.id);
    setSearch("");
    setAlbum("");
    setSelectedIds([]);
  };

  const openProfile = () => {
    setActiveView("profile");
    setShowMobileMenu(false);
    setSelectedIds([]);
    clearAiSearch();
  };

  const returnToGallery = () => {
    setActiveView("gallery");
    setActiveNav("overview");
    setSearch("");
    setAlbum("");
    setSelectedIds([]);
    clearAiSearch();
  };

  // ------------------------------------------
  // ALBUM FILTERING
  // ------------------------------------------

  const handleAlbumSelect = (albumName) => {
    setActiveView("gallery");
    setActiveNav("albums");
    setAlbum(albumName);
    setSearch("");
    setSelectedIds([]);
    setShowMobileMenu(false);
    clearAiSearch();
  };

  const clearFilters = () => {
    setSearch("");
    setAlbum("");
  };

  // ------------------------------------------
  // AI SEARCH
  // ------------------------------------------

  const handleAiSearch = async (event) => {
    event.preventDefault();

    const query = aiQuery.trim();

    if (!query || aiBusy) return;

    setAiBusy(true);
    setAiNotice("");
    setAiSearched(false);
    setAiResults([]);
    setSelectedIds([]);

    try {
      const response = await api.get("/photos/ai-search", {
        params: { q: query },
      });

      const results = response.data.photos || [];

      setAiResults(results);
      setAiSearched(true);

      if (results.length === 0) {
        setAiNotice(
          "No matching memories found. Try another description or check whether your photos have completed AI processing."
        );
      }
    } catch (error) {
      console.error("AI photo search failed:", error);

      setAiNotice(
        error.response?.data?.message ||
          "AI search failed. Check that the AI service is running and try again."
      );
    } finally {
      setAiBusy(false);
    }
  };

  const clearAiSearch = () => {
    setAiQuery("");
    setAiResults([]);
    setAiSearched(false);
    setAiNotice("");
  };

  // ------------------------------------------
  // PHOTO SELECTION
  // ------------------------------------------

  const togglePhotoSelection = (photoId) => {
    if (deleteBusy) return;

    setSelectedIds((current) =>
      current.includes(photoId)
        ? current.filter((id) => id !== photoId)
        : [...current, photoId]
    );
  };

  const allSelected =
    photos.length > 0 &&
    photos.every((photo) => selectedIds.includes(photo._id));

  const toggleSelectAll = () => {
    if (deleteBusy) return;

    setSelectedIds(
      allSelected ? [] : photos.map((photo) => photo._id)
    );
  };

  // ------------------------------------------
  // BULK MOVE TO TRASH
  // ------------------------------------------

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0 || deleteBusy) return;

    const idsToDelete = [...selectedIds];

    const confirmed = window.confirm(
      `Move ${idsToDelete.length} selected photo(s) to Trash? You can restore them later.`
    );

    if (!confirmed) return;

    setDeleteBusy(true);
    setNotice("");

    try {
      const response = await api.post("/photos/bulk-delete", {
        photoIds: idsToDelete,
      });

      setSelectedIds([]);

      await loadPhotos();

      setNotice(
        response.data.message ||
          "Selected photos moved to Trash successfully."
      );
    } catch (error) {
      setNotice(
        error.response?.data?.message ||
          "Could not move selected photos to Trash."
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  // ------------------------------------------
  // DELETE ALBUM
  // ------------------------------------------

  const handleDeleteAlbum = async () => {
    if (!album || albumDeleteBusy) return;

    if (album.toLowerCase() === "uncategorized") {
      window.alert("The Uncategorized category cannot be deleted.");
      return;
    }

    const confirmed = window.confirm(
      `Delete the "${album}" category? Its photos will be moved to Uncategorized.`
    );

    if (!confirmed) return;

    setAlbumDeleteBusy(true);
    setNotice("");

    try {
      const response = await api.delete(
        `/photos/albums/${encodeURIComponent(album)}`
      );

      setAlbum("");
      setSelectedIds([]);

      setNotice(
        response.data.message || "Category deleted successfully."
      );

      await loadPhotos();
    } catch (error) {
      setNotice(
        error.response?.data?.message ||
          "Could not delete this category."
      );
    } finally {
      setAlbumDeleteBusy(false);
    }
  };

  // ------------------------------------------
  // DISPLAY HELPERS
  // ------------------------------------------

  const hasFilters = Boolean(search || album);
  const displayName = user?.name?.split(" ")[0] || "there";

  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date()),
    []
  );

  const pageTitle =
    activeView === "profile"
      ? "Your Profile"
      : activeNav === "favorites"
        ? "Favorites"
        : activeNav === "timeline"
          ? "Timeline"
          : activeNav === "trash"
            ? "Trash"
            : activeNav === "duplicates"
              ? "Duplicate Photos"
              : activeNav === "smart-albums"
                ? "Smart Albums"
                : album
                  ? album
                  : activeNav === "albums"
                    ? "Your Albums"
                    : activeNav === "photos"
                      ? "All Photos"
                      : "Overview";

  // ------------------------------------------
  // SIDEBAR
  // ------------------------------------------

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <button
        type="button"
        onClick={returnToGallery}
        className="flex items-center gap-3 px-6 py-6 text-left"
      >
        <img
          src="/logo.png"
          alt="RecallVision"
          className="h-10 w-10 shrink-0 object-contain"
        />

        <div>
          <p className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            RecallVision
          </p>

          <p className="text-[10px] font-medium uppercase tracking-[0.2em] rv-subtle">
            Smart memory space
          </p>
        </div>
      </button>

      <div className="mx-5 border-t rv-border" />

      <div className="px-4 pt-6">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] rv-subtle">
          Workspace
        </p>

        <nav className="space-y-1">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeView === "gallery" && activeNav === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item)}
                disabled={!item.enabled}
                title={item.label}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${
                  isActive
                    ? "bg-indigo-500/10 text-indigo-500"
                    : item.enabled
                      ? "rv-muted hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      : "cursor-not-allowed opacity-40"
                }`}
              >
                <Icon size={19} />
                <span className="flex-1">{item.label}</span>
                {isActive && <ChevronRight size={15} />}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="px-4 pt-8">
        <div className="mb-3 flex items-center justify-between px-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] rv-subtle">
            Your albums
          </p>

          <span className="text-xs rv-subtle">{albums.length}</span>
        </div>

        <div className="max-h-52 space-y-1 overflow-y-auto">
          {albums.length > 0 ? (
            albums.map((albumName) => {
              const isActive =
                activeNav === "albums" && album === albumName;

              return (
                <button
                  key={albumName}
                  type="button"
                  onClick={() => handleAlbumSelect(albumName)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                    isActive
                      ? "bg-indigo-500/10 font-medium text-indigo-500"
                      : "rv-muted hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <FolderOpen size={17} />
                  <span className="truncate">{albumName}</span>
                </button>
              );
            })
          ) : (
            <p className="px-3 py-2 text-xs rv-subtle">
              Your albums will appear here.
            </p>
          )}
        </div>
      </div>

      <div className="flex-1" />

      <div className="border-t rv-border p-4">
        <button
          type="button"
          onClick={openProfile}
          className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:bg-[var(--bg-hover)] ${
            activeView === "profile" ? "bg-indigo-500/10" : ""
          }`}
        >
          {user?.profilePicture ? (
            <img
              src={user.profilePicture}
              alt="Profile"
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-500/10 text-indigo-500">
              <UserRound size={19} />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {user?.name || "Your account"}
            </p>
            <p className="truncate text-xs rv-subtle">View profile</p>
          </div>

          <ChevronRight size={16} className="rv-subtle" />
        </button>
      </div>
    </div>
  );

  // ------------------------------------------
  // MAIN DASHBOARD
  // ------------------------------------------

  return (
    <main className="rv-app min-h-screen">
      <div className="min-h-screen lg:flex">
        {/* DESKTOP SIDEBAR */}
        <aside className="rv-header fixed inset-y-0 left-0 z-40 hidden w-[260px] border-r rv-border lg:block">
          <SidebarContent />
        </aside>

        {/* MOBILE SIDEBAR */}
        {showMobileMenu && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setShowMobileMenu(false)}
              className="absolute inset-0 bg-black/50"
            />

            <aside className="rv-header absolute inset-y-0 left-0 z-10 w-[280px] border-r rv-border shadow-2xl">
              <div className="absolute right-3 top-4 z-20">
                <button
                  type="button"
                  onClick={() => setShowMobileMenu(false)}
                  aria-label="Close menu"
                  className="rounded-lg p-2 rv-muted hover:bg-[var(--bg-hover)]"
                >
                  <X size={20} />
                </button>
              </div>

              <SidebarContent />
            </aside>
          </div>
        )}

        {/* MAIN CONTENT */}
        <div className="min-w-0 flex-1 lg:ml-[260px]">
          {/* TOP BAR */}
          <header className="rv-header sticky top-0 z-30 border-b rv-border">
            <div className="flex min-h-[72px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowMobileMenu(true)}
                  aria-label="Open navigation"
                  className="rounded-xl border rv-border p-2.5 rv-muted transition hover:bg-[var(--bg-hover)] lg:hidden"
                >
                  <Menu size={19} />
                </button>

                <div className="min-w-0">
                  <h1 className="truncate text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                    {pageTitle}
                  </h1>

                  <p className="hidden text-xs rv-subtle sm:block">
                    {formattedDate}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <span className="hidden text-sm rv-muted md:block">
                  Welcome, {displayName}
                </span>

                <button
                  type="button"
                  onClick={openProfile}
                  title="View profile"
                  aria-label="View profile"
                  className="flex items-center gap-2 rounded-xl border rv-border p-2 text-sm rv-muted transition hover:bg-[var(--bg-hover)]"
                >
                  {user?.profilePicture ? (
                    <img
                      src={user.profilePicture}
                      alt="Profile"
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    <UserRound size={19} />
                  )}

                  <span className="hidden sm:inline">Profile</span>
                </button>

                <ThemeToggle />

                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="rounded-xl border rv-border p-2.5 rv-muted transition hover:bg-red-500/10 hover:text-red-500"
                >
                  <LogOut size={18} />
                </button>
              </div>
            </div>
          </header>

          {/* MOBILE QUICK NAVIGATION */}
          <div className="rv-header flex gap-2 overflow-x-auto border-b rv-border px-4 py-3 lg:hidden">
            {navigationItems
              .filter((item) => item.enabled)
              .map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeView === "gallery" && activeNav === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item)}
                    className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                      isActive
                        ? "bg-indigo-500/10 text-indigo-500"
                        : "rv-muted hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <Icon size={15} />
                    {item.label}
                  </button>
                );
              })}

            <button
              type="button"
              onClick={openProfile}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                activeView === "profile"
                  ? "bg-indigo-500/10 text-indigo-500"
                  : "rv-muted hover:bg-[var(--bg-hover)]"
              }`}
            >
              <UserRound size={15} />
              Profile
            </button>
          </div>

          {/* PAGE CONTENT */}
          {activeView === "profile" ? (
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              <Profile />
            </div>
          ) : activeNav === "timeline" ? (
            <div className="mx-auto max-w-[1600px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
              <TimelineView />
            </div>
          ) : activeNav === "trash" ? (
            <div className="mx-auto max-w-[1600px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
              <TrashView />
            </div>
          ) : activeNav === "duplicates" ? (
            <div className="mx-auto max-w-[1600px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
              <DuplicatePhotos />
            </div>
          ) : activeNav === "smart-albums" ? (
            <div className="mx-auto max-w-[1600px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
              <SmartAlbums />
            </div>
          ) : (
            <div className="mx-auto max-w-[1600px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
              {/* OVERVIEW HERO */}
              <section className="mb-8 flex flex-col justify-between gap-5 rounded-3xl border rv-border bg-[var(--bg-card)] p-6 sm:p-8 xl:flex-row xl:items-center">
                <div className="max-w-2xl">
                  <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-500">
                    <Sparkles size={14} />
                    AI-POWERED MEMORY SPACE
                  </div>

                  <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                    Every memory, within reach.
                  </h2>

                  <p className="mt-2 max-w-xl text-sm leading-6 rv-muted sm:text-base">
                    Store your photographs, automatically understand their
                    contents, and find them using natural language.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowUpload(true)}
                  className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-600"
                >
                  <Plus size={19} />
                  Add a memory
                </button>
              </section>

              {/* DASHBOARD STATISTICS */}
              <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rv-card rounded-2xl border rv-border p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm rv-muted">Total memories</p>
                      <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
                        {busy ? "—" : totalPhotos}
                      </p>
                    </div>

                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-500">
                      <Images size={22} />
                    </div>
                  </div>

                  <p className="mt-3 text-xs rv-subtle">
                    Photos matching the current view
                  </p>
                </div>

                <div className="rv-card rounded-2xl border rv-border p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm rv-muted">Albums</p>
                      <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
                        {albums.length}
                      </p>
                    </div>

                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-violet-500/10 text-violet-500">
                      <FolderOpen size={22} />
                    </div>
                  </div>

                  <p className="mt-3 text-xs rv-subtle">
                    Your photo collections
                  </p>
                </div>

                <div className="rv-card rounded-2xl border rv-border p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm rv-muted">AI indexed</p>
                      <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
                        {busy ? "—" : aiStats.analyzed}
                      </p>
                    </div>

                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-500">
                      <Sparkles size={22} />
                    </div>
                  </div>

                  <p className="mt-3 text-xs rv-subtle">
                    Completed AI analysis in loaded photos
                  </p>
                </div>

                <div className="rv-card rounded-2xl border rv-border p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm rv-muted">AI needs attention</p>
                      <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
                        {busy ? "—" : aiStats.needsAttention}
                      </p>
                    </div>

                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-500">
                      <AlertCircle size={22} />
                    </div>
                  </div>

                  <p className="mt-3 text-xs rv-subtle">
                    Failed or not-yet-processed loaded photos
                  </p>
                </div>
              </section>

              {/* AI PROCESSING SUMMARY */}
              {!busy && (
                <section className="mb-6 rounded-2xl border rv-border bg-[var(--bg-card)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        AI processing overview
                      </p>
                      <p className="mt-1 text-xs rv-subtle">
                        Status of the photos currently loaded
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs">
                      <span className="flex items-center gap-1.5 text-emerald-500">
                        <CheckCircle2 size={14} />
                        {aiStats.analyzed} completed
                      </span>

                      <span className="flex items-center gap-1.5 text-amber-500">
                        <Clock3 size={14} />
                        {aiStats.processing} processing
                      </span>

                      <span className="flex items-center gap-1.5 text-red-500">
                        <AlertCircle size={14} />
                        {aiStats.failed} failed
                      </span>
                    </div>
                  </div>
                </section>
              )}

              {/* NORMAL SEARCH AND ALBUM FILTER */}
              {activeNav !== "favorites" && (
                <section className="mb-6 grid gap-3 sm:grid-cols-[1fr_auto]">
                  <div className="flex items-center gap-3 rounded-xl border rv-border bg-[var(--bg-card)] px-4">
                    <Search size={18} className="shrink-0 rv-subtle" />

                    <input
                      type="search"
                      value={search}
                      disabled={deleteBusy}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setAlbum("");
                        setActiveNav("photos");
                        clearAiSearch();
                      }}
                      placeholder="Search titles, albums, or tags..."
                      aria-label="Search photographs"
                      className="w-full bg-transparent py-3.5 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-50"
                    />
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border rv-border bg-[var(--bg-card)] px-3">
                    <SlidersHorizontal size={17} className="shrink-0 rv-subtle" />

                    <select
                      value={album}
                      disabled={albumDeleteBusy || deleteBusy}
                      onChange={(event) => {
                        setAlbum(event.target.value);
                        setSearch("");
                        setActiveNav("albums");
                        clearAiSearch();
                      }}
                      aria-label="Filter by category"
                      className="min-w-32 bg-transparent py-3 text-sm text-[var(--text-primary)] outline-none disabled:opacity-50"
                    >
                      <option value="">All categories</option>

                      {albums.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>

                    {album &&
                      album.toLowerCase() !== "uncategorized" && (
                        <button
                          type="button"
                          onClick={handleDeleteAlbum}
                          disabled={albumDeleteBusy || deleteBusy}
                          title="Delete category and move its photos to Uncategorized"
                          aria-label="Delete selected category"
                          className="rounded-lg p-2 text-red-500 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                  </div>
                </section>
              )}

              {/* AI NATURAL LANGUAGE SEARCH */}
              {activeNav !== "favorites" && (
                <section className="mb-6 rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.04] p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Sparkles size={18} className="text-indigo-500" />

                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Search memories with AI
                    </h2>

                    <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-500">
                      AI POWERED
                    </span>
                  </div>

                  <p className="mb-3 text-xs leading-5 rv-muted">
                    Search by objects, colours, scenes, or natural-language
                    descriptions.
                  </p>

                  <form onSubmit={handleAiSearch} className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="search"
                      value={aiQuery}
                      onChange={(event) => {
                        setAiQuery(event.target.value);
                        setAiResults([]);
                        setAiSearched(false);
                        setAiNotice("");
                      }}
                      maxLength={200}
                      placeholder='Try "yellow car", "dog in a park", or "beach sunset"'
                      aria-label="Describe the photo you want to find"
                      className="min-w-0 flex-1 rounded-xl border rv-border bg-[var(--bg-card)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-indigo-500"
                    />

                    <button
                      type="submit"
                      disabled={!aiQuery.trim() || aiBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Sparkles size={16} />
                      {aiBusy ? "Searching..." : "AI Search"}
                    </button>

                    {(aiSearched || aiQuery) && (
                      <button
                        type="button"
                        onClick={clearAiSearch}
                        disabled={aiBusy}
                        className="rounded-xl border rv-border px-4 py-3 text-sm rv-muted transition hover:bg-[var(--bg-hover)]"
                      >
                        Clear
                      </button>
                    )}
                  </form>

                  {aiNotice && (
                    <p role="status" aria-live="polite" className="mt-3 text-sm rv-muted">
                      {aiNotice}
                    </p>
                  )}
                </section>
              )}

              {/* FILTER CONTROLS */}
              {hasFilters && activeNav !== "favorites" && !aiSearched && (
                <div className="mb-5 flex items-center justify-between gap-3">
                  <p className="text-sm rv-muted">Showing filtered results</p>

                  <button
                    type="button"
                    onClick={clearFilters}
                    disabled={deleteBusy || albumDeleteBusy}
                    className="rounded-lg border rv-border px-3 py-2 text-sm rv-muted transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    Clear filters
                  </button>
                </div>
              )}

              {/* BULK SELECTION TOOLBAR */}
              {!aiSearched && !busy && photos.length > 0 && (
                <section className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border rv-border bg-[var(--bg-card)] p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      disabled={deleteBusy}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm rv-muted transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {allSelected ? <CheckSquare size={18} /> : <Square size={18} />}
                      {allSelected ? "Deselect all" : "Select all shown"}
                    </button>

                    <span className="text-sm rv-muted">
                      {selectedIds.length} selected
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    disabled={
                      selectedIds.length === 0 ||
                      deleteBusy ||
                      albumDeleteBusy
                    }
                    className="flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 size={16} />
                    {deleteBusy ? "Moving..." : `Move to Trash (${selectedIds.length})`}
                  </button>
                </section>
              )}

              {/* GALLERY HEADING */}
              <div className="mb-5 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    {aiSearched
                      ? `AI results for "${aiQuery.trim()}"`
                      : activeNav === "favorites"
                        ? "Your favorite memories"
                        : album ||
                          (activeNav === "albums"
                            ? "Browse your albums"
                            : activeNav === "photos"
                              ? "All your photos"
                              : "Your memories")}
                  </h2>

                  <p className="mt-1 text-sm rv-subtle">
                    {aiBusy
                      ? "Searching your memories..."
                      : aiSearched
                        ? `${aiResults.length} matching photo${aiResults.length === 1 ? "" : "s"}`
                        : busy
                          ? "Loading photographs..."
                          : `${photos.length} photo${photos.length === 1 ? "" : "s"} loaded${totalPhotos > photos.length ? ` · ${totalPhotos} total` : ""}`}
                  </p>
                </div>

                <span className="hidden text-xs rv-subtle sm:block">
                  Newest first
                </span>
              </div>

              {/* STATUS MESSAGE */}
              {notice && (
                <div role="status" aria-live="polite" className="mb-5 rounded-xl border rv-border bg-[var(--bg-card)] px-4 py-3 text-sm rv-muted">
                  {notice}
                </div>
              )}

              {/* AI RESULTS */}
              {aiSearched ? (
                aiBusy ? (
                  <div className="py-12 text-center text-sm rv-muted">
                    Finding visually related memories...
                  </div>
                ) : aiResults.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {aiResults.map((photo) => (
                      <PhotoCard
                        key={photo._id}
                        photo={photo}
                        onChanged={loadPhotos}
                        selectable={false}
                        selected={false}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-3xl border border-dashed rv-border px-6 py-12 text-center">
                    <Sparkles size={25} className="mx-auto mb-3 text-indigo-500" />
                    <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                      No matching memories yet
                    </h3>
                    <p className="mt-2 text-sm rv-muted">
                      Try another description, or upload photos so RecallVision
                      can generate their AI embeddings and image metadata.
                    </p>
                  </div>
                )
              ) : busy ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, index) => (
                    <div key={index} className="aspect-[4/3] animate-pulse rounded-2xl bg-[var(--bg-card)]" />
                  ))}
                </div>
              ) : photos.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {photos.map((photo) => (
                    <PhotoCard
                      key={photo._id}
                      photo={photo}
                      onChanged={loadPhotos}
                      selectable
                      selected={selectedIds.includes(photo._id)}
                      onSelect={togglePhotoSelection}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed rv-border px-6 py-16 text-center">
                  <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-500">
                    {activeNav === "favorites" ? <Heart size={25} /> : <Images size={25} />}
                  </div>

                  <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                    {activeNav === "favorites" ? "No favorite photos yet" : "No memories found"}
                  </h3>

                  <p className="mt-2 text-sm rv-muted">
                    {activeNav === "favorites"
                      ? "Tap the heart on any photo to add it to your favorites."
                      : hasFilters
                        ? "Try another search or clear your filters."
                        : "Upload your first photograph to start your library."}
                  </p>

                  {activeNav !== "favorites" && !hasFilters && (
                    <button
                      type="button"
                      onClick={() => setShowUpload(true)}
                      className="mt-5 rounded-xl bg-indigo-500 px-4 py-2.5 font-semibold text-white transition hover:bg-indigo-600"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ImagePlus size={17} />
                        Upload first photo
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* FEATURE NOTE */}
              <div className="mt-10 flex flex-col gap-3 rounded-2xl border rv-border bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-500/10 text-indigo-500">
                  <Sparkles size={19} />
                </div>

                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    More ways to explore your memories
                  </p>
                  <p className="mt-1 text-xs leading-5 rv-muted">
                    RecallVision uses image descriptions, detected objects,
                    colours, and semantic embeddings to help you find photos.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* UPLOAD MODAL */}
          {showUpload && (
            <UploadPanel
              onClose={() => setShowUpload(false)}
              onUploaded={() => {
                setShowUpload(false);
                clearAiSearch();
                loadPhotos();
              }}
            />
          )}

          {/* FOOTER */}
          <footer className="border-t rv-border px-4 py-6 text-center text-xs rv-subtle sm:px-6">
            RecallVision · Your memories, easier to find.
          </footer>
        </div>
      </div>
    </main>
  );
}
