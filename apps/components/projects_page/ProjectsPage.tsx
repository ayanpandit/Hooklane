"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  apiRequest,
  getStoredUser,
  setStoredUser,
  logout,
  User,
} from "@/lib/auth";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Project {
  id: string;
  name: string;
  description?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ─── Project Card ─────────────────────────────────────────────────────────────

function ProjectCard({
  project,
  onDelete,
}: {
  project: Project;
  onDelete: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirming(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDelete = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    const res = await apiRequest(`/api/projects/${project.id}`, {
      method: "DELETE",
    });
    if (res.success) {
      onDelete(project.id);
    } else {
      setDeleting(false);
      setConfirming(false);
      setMenuOpen(false);
    }
  };

  return (
    <div className="group relative flex flex-col justify-between rounded-2xl border border-black/10 bg-white p-5 sm:p-6 shadow-sm transition hover:shadow-md hover:border-black/20 min-h-[160px]">
      {/* Three-dot menu */}
      <div ref={menuRef} className="absolute top-4 right-4">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((v) => !v);
            setConfirming(false);
          }}
          className="flex items-center justify-center w-7 h-7 rounded-full text-neutral-400 hover:text-black hover:bg-neutral-100 transition opacity-0 group-hover:opacity-100 focus:opacity-100"
          aria-label="Project options"
        >
          <svg width="16" height="16" fill="currentColor" viewBox="0 0 20 20">
            <circle cx="10" cy="4" r="1.5" />
            <circle cx="10" cy="10" r="1.5" />
            <circle cx="10" cy="16" r="1.5" />
          </svg>
        </button>

        {menuOpen && (
          <div className="absolute right-0 mt-1 w-44 rounded-xl border border-black/10 bg-white shadow-xl z-20 p-1.5 origin-top-right">
            {!confirming ? (
              <button
                onClick={handleDelete}
                className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 rounded-lg transition"
              >
                Delete project
              </button>
            ) : (
              <div className="px-3 py-2 space-y-2">
                <p className="text-xs text-neutral-700 font-medium">Delete permanently?</p>
                <p className="text-[11px] text-neutral-500">This cannot be undone.</p>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="w-full rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition"
                >
                  {deleting ? "Deleting…" : "Yes, delete"}
                </button>
                <button
                  onClick={() => { setConfirming(false); setMenuOpen(false); }}
                  className="w-full rounded-lg px-3 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 transition"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Content */}
      <div>
        <h3 className="text-sm font-semibold text-black pr-8 leading-snug line-clamp-2">
          {project.name}
        </h3>
        {project.description && (
          <p className="mt-1.5 text-xs text-neutral-500 line-clamp-2 leading-relaxed">
            {project.description}
          </p>
        )}
      </div>

      <div className="mt-4 text-[11px] text-neutral-400">
        Created {formatDate(project.createdAt)}
      </div>
    </div>
  );
}

// ─── Create Project Modal ─────────────────────────────────────────────────────

function CreateProjectModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (project: Project) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Project name is required."); return; }
    setLoading(true);
    setError("");
    const res = await apiRequest<{ project: Project }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), description: description.trim() || undefined }),
    });
    setLoading(false);
    if (res.success && res.data?.project) {
      onCreate(res.data.project);
    } else {
      setError(res.error || "Failed to create project.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm px-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-md rounded-2xl bg-[#F5F2EB] border border-black/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-bold text-black">New project</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-black transition">
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
              Project name <span className="text-red-500">*</span>
            </label>
            <input
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder="e.g. WhatsApp Support Bot"
              className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-black placeholder-neutral-400 outline-none focus:border-black/40 focus:ring-2 focus:ring-black/5 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
              Description <span className="text-neutral-400 font-normal">(optional)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="What is this project for?"
              className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-black placeholder-neutral-400 outline-none focus:border-black/40 focus:ring-2 focus:ring-black/5 transition resize-none"
            />
          </div>

          {error && (
            <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg border border-red-100">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-full border border-black/20 px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-black/5 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="flex-1 rounded-full bg-black px-4 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 transition"
            >
              {loading ? "Creating…" : "Create project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ProjectsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  useEffect(() => {
    const cached = getStoredUser();
    if (cached) setUser(cached);

    Promise.all([
      apiRequest<{ user: User }>("/api/auth/me"),
      apiRequest<{ projects: Project[] }>("/api/projects"),
    ]).then(([meRes, projectsRes]) => {
      if (meRes.success && meRes.data?.user) {
        setUser(meRes.data.user);
        setStoredUser(meRes.data.user);
      } else {
        setStoredUser(null);
        router.replace("/login");
        return;
      }
      if (projectsRes.success && projectsRes.data?.projects) {
        setProjects(projectsRes.data.projects);
      }
      setLoading(false);
    });
  }, [router]);

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setUserMenuOpen(false);
    router.replace("/login");
  };

  const handleProjectCreated = (project: Project) => {
    setProjects((prev) => [project, ...prev]);
    setShowModal(false);
  };

  const handleProjectDeleted = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  if (!user && !loading) return null;

  return (
    <div className="min-h-screen w-full bg-[#F5F2EB] text-[#111111]">
      {/* Nav */}
      <header className="flex w-full items-center justify-between px-5 sm:px-8 md:px-12 lg:px-16 py-5 sm:py-6 border-b border-black/10">
        <Link href="/" className="flex items-center gap-3 transition hover:opacity-85">
          <img src="/logo.png" alt="Hooklane Logo" className="h-8 w-8 rounded-full object-contain shadow-sm" />
          <span className="text-lg font-bold tracking-tight text-black">Hooklane</span>
        </Link>

        {user && (
          <div className="relative">
            <button
              onClick={() => setUserMenuOpen((v) => !v)}
              className="flex items-center gap-2.5 rounded-full border border-black/20 bg-white/70 backdrop-blur-sm px-4 py-1.5 text-xs sm:text-sm font-semibold text-black transition hover:border-black hover:bg-white active:scale-95 shadow-sm"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-black text-white text-[11px] font-bold">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <span className="max-w-[120px] sm:max-w-[180px] truncate">{user.name}</span>
              <svg className={`h-3.5 w-3.5 text-neutral-500 transition-transform ${userMenuOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {userMenuOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-black/10 bg-white p-2 shadow-xl z-50">
                <div className="px-3 py-2 border-b border-black/5">
                  <p className="text-xs font-semibold text-black truncate">{user.name}</p>
                  <p className="text-[11px] text-neutral-500 truncate">{user.email}</p>
                </div>
                <div className="pt-1 space-y-0.5">
                  <button onClick={handleLogout} className="w-full text-left px-3 py-2 text-xs text-neutral-700 hover:text-black hover:bg-neutral-100 rounded-xl transition">
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Page body */}
      <main className="px-5 sm:px-8 md:px-12 lg:px-16 py-8 sm:py-10 max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-black">Projects</h1>
            <p className="mt-1 text-sm text-neutral-500">
              {loading ? "Loading…" : `${projects.length} project${projects.length !== 1 ? "s" : ""}`}
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-full bg-black px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 active:scale-95 transition shadow-sm self-start sm:self-auto"
          >
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            New project
          </button>
        </div>

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="rounded-2xl border border-black/8 bg-white p-5 min-h-[160px] animate-pulse">
                <div className="h-3.5 w-3/4 rounded bg-neutral-200 mb-3" />
                <div className="h-3 w-1/2 rounded bg-neutral-100" />
              </div>
            ))}
          </div>
        )}

        {!loading && projects.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 sm:py-28 text-center">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-black/10 bg-white shadow-sm">
              <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" className="text-neutral-400">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
            <h2 className="text-base font-semibold text-black">No projects yet</h2>
            <p className="mt-1.5 text-sm text-neutral-500 max-w-xs">
              Create your first project to start building with Hooklane.
            </p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-black px-6 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 active:scale-95 transition"
            >
              <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
              </svg>
              Create a project
            </button>
          </div>
        )}

        {!loading && projects.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onDelete={handleProjectDeleted}
              />
            ))}
          </div>
        )}
      </main>

      {showModal && (
        <CreateProjectModal
          onClose={() => setShowModal(false)}
          onCreate={handleProjectCreated}
        />
      )}
    </div>
  );
}
