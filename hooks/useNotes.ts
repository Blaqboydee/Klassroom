"use client";

import { useCallback, useEffect, useState } from "react";
import type { PublicNote } from "@/models/Note";

/** Notes for the given classrooms (instructors also get scheduled and hidden ones). */
export function useNotes(classroomIds: string[]) {
  const [notes, setNotes] = useState<PublicNote[]>([]);
  const [loading, setLoading] = useState(true);
  const key = classroomIds.join(",");

  const refetch = useCallback(async () => {
    const ids = key ? key.split(",") : [];
    if (ids.length === 0) { setNotes([]); setLoading(false); return; }
    const params = new URLSearchParams();
    ids.forEach((id) => params.append("classroomId", id));
    try {
      const res = await fetch(`/api/notes?${params.toString()}`, { cache: "no-store" });
      const data = res.ok ? await res.json() as { notes: PublicNote[] } : { notes: [] };
      setNotes(data.notes);
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    let cancelled = false;
    (async () => { if (!cancelled) await refetch(); })();
    return () => { cancelled = true; };
  }, [refetch]);

  return { notes, setNotes, loading, refetch };
}

/**
 * Upload a PDF straight to storage: ask our API for a signed URL, then PUT the
 * file there with progress. Resolves to the storage key to register the note with.
 */
export async function uploadNotePdf(classroomId: string, file: File, onProgress?: (fraction: number) => void): Promise<string> {
  const res = await fetch("/api/notes/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ classroomId, contentType: "application/pdf", size: file.size }),
  });
  const json = await res.json().catch(() => ({})) as { key?: string; uploadUrl?: string; error?: string };
  if (!res.ok || !json.key || !json.uploadUrl) throw new Error(json.error ?? "Couldn't start the upload");

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", json.uploadUrl!);
    xhr.setRequestHeader("Content-Type", "application/pdf");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload failed — check your connection and try again"));
    xhr.send(file);
  });
  return json.key;
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** "Class 21 · HTML Graphics and OOP" */
export function noteLabel(n: Pick<PublicNote, "classNumber" | "title">) {
  return n.classNumber !== null ? `Class ${n.classNumber} · ${n.title}` : n.title;
}
