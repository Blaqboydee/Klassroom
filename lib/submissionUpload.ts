"use client";

// Browser side of attaching files to a submission.

/** Upload one file straight to storage; resolves to the reference the submission API expects. */
export async function uploadSubmissionFile(
  assignmentId: string,
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<{ key: string; name: string }> {
  const res = await fetch("/api/submissions/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ assignmentId, fileName: file.name, size: file.size }),
  });
  const json = await res.json().catch(() => ({})) as { key?: string; uploadUrl?: string; contentType?: string; error?: string };
  if (!res.ok || !json.key || !json.uploadUrl || !json.contentType) throw new Error(json.error ?? `Couldn't upload “${file.name}”`);

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", json.uploadUrl!);
    xhr.setRequestHeader("Content-Type", json.contentType!); // must match what the server signed
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload of “${file.name}” failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error(`Upload of “${file.name}” failed — check your connection and try again`));
    xhr.send(file);
  });
  return { key: json.key, name: file.name };
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
