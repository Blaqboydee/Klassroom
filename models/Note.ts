// models/Note.ts — a class note (PDF) an instructor uploads to a classroom.

export interface Note {
  id: string;
  classroomId: string;
  title: string;
  classNumber: number | null; // e.g. 21 for "Class 21"; used for ordering
  fileKey: string;            // object key in R2, e.g. notes/<classroomId>/<random>.pdf
  fileName: string;           // original file name, used for downloads
  fileSize: number;           // bytes
  publishAt: string;          // ISO datetime; students see the note from this moment
  hidden: boolean;            // instructor can pull a note without deleting it
  uploadedBy: string;         // admin userId
  createdAt: string;
  updatedAt: string;
}

/** What students get: no storage internals. */
export type PublicNote = Omit<Note, "fileKey" | "uploadedBy">;
